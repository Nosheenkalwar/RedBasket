import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, In, Repository } from 'typeorm';
import { Order, OrderItem, OrderStatusHistory, Payment } from '../entities/order.entity';
import { ReturnItem, ReturnRequest, ReturnStatus } from '../entities/return.entity';
import { Inventory } from '../entities/inventory.entity';
import { StockMovement } from '../entities/stock-movement.entity';
import { ActivityService } from '../activity/activity.service';
import { AuthUser } from '../common/auth';
import { paging } from '../common/helpers';
import { RETURN_DAYS } from '../orders/orders.service';
import { CreateReturnDto } from './dto';

const OPEN: ReturnStatus[] = ['requested', 'approved'];
const REL = { order: true, customer: true, replacementOrder: true, items: { orderItem: { product: true } } } as const;
export const STATUS_TEXT: Record<ReturnStatus, string> = { requested: 'Requested', approved: 'Approved', rejected: 'Rejected', completed: 'Completed' };

@Injectable()
export class ReturnsService {
  constructor(
    @InjectRepository(ReturnRequest) private requests: Repository<ReturnRequest>,
    @InjectRepository(Order) private orders: Repository<Order>,
    private activity: ActivityService,
    private db: DataSource,
  ) {}

  // ---------- customer ----------

  async create(customerId: number, orderNumber: string, dto: CreateReturnDto) {
    const order = await this.orders.findOne({ where: { orderNumber, customer: { id: customerId } }, relations: { items: true, history: true } });
    if (!order) throw new NotFoundException('Order not found.');
    const delivered = order.history.find((h) => h.status === 'delivered')?.changedAt;
    if (order.status !== 'delivered' || !delivered) throw new BadRequestException('Only delivered orders can be returned or exchanged.');
    if (Date.now() - new Date(delivered).getTime() > RETURN_DAYS * 86_400_000) throw new BadRequestException('The return period for this order has ended.');

    const items = dto.items.map((l) => {
      const oi = order.items.find((i) => i.id === l.orderItemId);
      if (!oi) throw new BadRequestException('That item is not part of this order.');
      if (l.quantity > oi.quantity) throw new BadRequestException(`You bought only ${oi.quantity} of ${oi.productName}.`);
      return { oi, quantity: l.quantity };
    });
    // only one open request per order item (REQ-RET-3)
    const open = await this.db.getRepository(ReturnItem).find({ where: { orderItem: { id: In(items.map((i) => i.oi.id)) }, request: { status: In(OPEN) } }, relations: { orderItem: true } });
    if (open.length) throw new ConflictException(`A request for ${open[0].orderItem.productName} is already in progress.`);

    const saved = await this.requests.save({
      order: { id: order.id }, customer: { id: customerId }, type: dto.type, reason: dto.reason, comment: dto.comment?.trim() || '', photoUrl: dto.photoUrl || null,
      refundAmount: items.reduce((a, i) => a + i.oi.unitPrice * i.quantity, 0),
      history: [{ status: 'requested', note: 'Request sent by customer', at: new Date().toISOString(), by: 'Customer' }],
      items: items.map((i) => ({ orderItem: { id: i.oi.id }, quantity: i.quantity })),
    } as Partial<ReturnRequest>);
    return this.view(await this.find(saved.id));
  }

  async mine(customerId: number) {
    const rows = await this.requests.find({ where: { customer: { id: customerId } }, relations: REL, order: { createdAt: 'DESC' } });
    return rows.map((r) => this.view(r));
  }

  // ---------- staff ----------

  async list(query: { status?: string; q?: string; page?: string }) {
    const { page, pageSize, skip, take } = paging(query);
    const qb = this.requests.createQueryBuilder('r').leftJoinAndSelect('r.order', 'o').leftJoinAndSelect('r.customer', 'c')
      .leftJoinAndSelect('r.items', 'ri').leftJoinAndSelect('ri.orderItem', 'oi').orderBy('r.createdAt', 'DESC').skip(skip).take(take);
    if (query.status) qb.andWhere('r.status = :s', { s: query.status });
    const q = query.q?.trim();
    if (q) qb.andWhere(new Brackets((w) => w.where('o.orderNumber ILIKE :q', { q: `%${q}%` }).orWhere("CONCAT(c.firstName, ' ', c.lastName) ILIKE :q", { q: `%${q}%` })));
    const [rows, total] = await qb.getManyAndCount();
    const counts = await this.requests.createQueryBuilder('r').select('r.status', 'status').addSelect('COUNT(*)', 'n').groupBy('r.status').getRawMany();
    return { items: rows.map((r) => this.view(r)), total, page, pageSize, counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])) };
  }

  async detail(id: number) {
    return this.view(await this.find(id));
  }

  async approve(me: AuthUser, id: number, note = '') {
    const r = await this.must(id, 'requested');
    await this.move(r, 'approved', note.trim() || 'Approved. Please keep the item ready for pickup.', me);
    return this.detail(id);
  }

  async reject(me: AuthUser, id: number, note = '') {
    if (!note.trim()) throw new BadRequestException('Please write a reason for rejecting this request.');
    const r = await this.must(id, 'requested');
    await this.move(r, 'rejected', note.trim(), me);
    return this.detail(id);
  }

  /** item reached the store: good items go back on the shelf, damaged ones are only recorded (REQ-HR-3) */
  async receive(me: AuthUser, id: number, conditions: { itemId: number; condition: 'good' | 'damaged' }[]) {
    const r = await this.must(id, 'approved');
    if (r.itemsReceived) throw new BadRequestException('Items are already marked as received.');
    await this.db.transaction(async (tx) => {
      for (const item of r.items) {
        const c = conditions.find((x) => x.itemId === item.id)?.condition;
        if (!c) throw new BadRequestException('Choose Good or Damaged for every item.');
        const productId = item.orderItem.product.id;
        const inv = await tx.findOneOrFail(Inventory, { where: { product: { id: productId } }, lock: { mode: 'pessimistic_write' } });
        const change = c === 'good' ? item.quantity : 0;
        await tx.update(Inventory, inv.id, { quantityOnHand: inv.quantityOnHand + change });
        await tx.save(StockMovement, { product: { id: productId }, staff: { id: me.id }, order: { id: r.order.id }, movementType: c === 'good' ? 'return' : 'damaged',
          quantityChange: change, quantityAfter: inv.quantityOnHand + change, note: `${c === 'good' ? 'Returned' : 'Damaged'} ${item.quantity} from ${r.order.orderNumber}` });
        await tx.update(ReturnItem, item.id, { condition: c });
      }
      r.history.push({ status: 'received', note: 'Item received at the store', at: new Date().toISOString(), by: me.name ?? 'Staff' });
      await tx.update(ReturnRequest, r.id, { itemsReceived: true, history: r.history });
    });
    await this.activity.log(me.id, 'Return item received', 'return', id, r.order.orderNumber!);
    return this.detail(id);
  }

  /** return: simulated refund. exchange: a free replacement order and stock goes down again (REQ-HR-4, REQ-HR-5) */
  async complete(me: AuthUser, id: number, convertToReturn = false) {
    const r = await this.must(id, 'approved');
    if (!r.itemsReceived) throw new BadRequestException('Mark the items as received first.');
    let note = '';
    await this.db.transaction(async (tx) => {
      if (r.type === 'exchange' && !convertToReturn) {
        const replacement = await this.replacementOrder(tx, r, me);
        await tx.update(ReturnRequest, r.id, { replacementOrder: { id: replacement.id } });
        note = `Replacement order ${replacement.orderNumber} created`;
      } else {
        await tx.update(ReturnRequest, r.id, { refundStatus: 'refunded', type: 'return' });
        note = `Refund of Rs. ${r.refundAmount.toLocaleString('en-US')} marked (test payment)`;
      }
      r.history.push({ status: 'completed', note, at: new Date().toISOString(), by: me.name ?? 'Staff' });
      await tx.update(ReturnRequest, r.id, { status: 'completed', history: r.history });
    });
    await this.activity.log(me.id, 'Return completed', 'return', id, `${r.order.orderNumber}: ${note}`);
    return this.detail(id);
  }

  private async replacementOrder(tx: EntityManager, r: ReturnRequest, me: AuthUser) {
    const o = r.order;
    for (const item of r.items) {
      const inv = await tx.findOneOrFail(Inventory, { where: { product: { id: item.orderItem.product.id } }, lock: { mode: 'pessimistic_write' } });
      if (inv.quantityOnHand < item.quantity) throw new ConflictException('Replacement item is out of stock. You can turn this request into a return instead.');
    }
    const order = await tx.save(Order, {
      customer: { id: r.customer.id }, status: 'confirmed',
      addressLabel: o.addressLabel, addressLine: o.addressLine, area: o.area, city: o.city, zone: o.zone,
      deliverySlot: 'Next available slot', courier: o.courier, weightKg: 0, shippingRules: ['Exchange: free replacement, no delivery fee'],
      notes: `Replacement for ${o.orderNumber}`, subtotal: 0, discount: 0, deliveryFee: 0, total: 0,
      items: r.items.map((i) => ({ product: { id: i.orderItem.product.id }, productName: i.orderItem.productName, unit: i.orderItem.unit, size: i.orderItem.size, unitPrice: 0, quantity: i.quantity, lineTotal: 0 })),
      history: [{ status: 'placed', remarks: `Exchange for ${o.orderNumber}` }, { status: 'confirmed', remarks: 'Exchange approved', changedBy: { id: me.id } }],
      payment: { method: 'exchange', amount: 0, status: 'paid', paidAt: new Date(), transactionRef: null } as Payment,
    } as unknown as Order);
    const number = `RB-${10000 + order.id}`;
    await tx.update(Order, order.id, { orderNumber: number });
    for (const i of r.items) {
      const inv = await tx.findOneOrFail(Inventory, { where: { product: { id: i.orderItem.product.id } } });
      const after = inv.quantityOnHand - i.quantity;
      await tx.update(Inventory, inv.id, { quantityOnHand: after });
      await tx.save(StockMovement, { product: { id: i.orderItem.product.id }, staff: { id: me.id }, order: { id: order.id }, movementType: 'exchange', quantityChange: -i.quantity, quantityAfter: after, note: `Exchange ${number} for ${o.orderNumber}` });
    }
    return { id: order.id, orderNumber: number };
  }

  private async move(r: ReturnRequest, status: ReturnStatus, note: string, me: AuthUser) {
    r.history.push({ status, note, at: new Date().toISOString(), by: me.name ?? 'Staff' });
    await this.requests.update(r.id, { status, staffNote: note, history: r.history });
    await this.activity.log(me.id, `Return ${status}`, 'return', r.id, `${r.order.orderNumber}: ${note}`);
  }

  private async must(id: number, status: ReturnStatus) {
    const r = await this.find(id);
    if (r.status !== status) throw new BadRequestException(`This request is already ${STATUS_TEXT[r.status].toLowerCase()}.`);
    return r;
  }

  private async find(id: number) {
    const r = await this.requests.findOne({ where: { id }, relations: REL });
    if (!r) throw new NotFoundException('Request not found.');
    return r;
  }

  view(r: ReturnRequest) {
    return {
      id: r.id, type: r.type, reason: r.reason, comment: r.comment, photoUrl: r.photoUrl, status: r.status, statusLabel: STATUS_TEXT[r.status],
      staffNote: r.staffNote, itemsReceived: r.itemsReceived, refundAmount: r.refundAmount, refundStatus: r.refundStatus,
      replacementOrder: r.replacementOrder?.orderNumber ?? null, history: r.history, createdAt: r.createdAt,
      order: { id: r.order?.id, orderNumber: r.order?.orderNumber },
      customer: r.customer && { name: `${r.customer.firstName} ${r.customer.lastName}`, phoneNumber: r.customer.phoneNumber },
      items: r.items?.map((i) => ({ id: i.id, name: i.orderItem.productName, unit: i.orderItem.unit, size: i.orderItem.size, quantity: i.quantity, unitPrice: i.orderItem.unitPrice, condition: i.condition, imageUrl: i.orderItem.product?.imageUrl ?? null })),
    };
  }
}
