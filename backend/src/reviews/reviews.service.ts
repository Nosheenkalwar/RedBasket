import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { Review } from '../entities/review.entity';
import { Order } from '../entities/order.entity';
import { Product } from '../entities/product.entity';
import { ActivityService } from '../activity/activity.service';
import { AuthUser } from '../common/auth';
import { paging } from '../common/helpers';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review) private reviews: Repository<Review>,
    @InjectRepository(Order) private orders: Repository<Order>,
    @InjectRepository(Product) private products: Repository<Product>,
    private activity: ActivityService,
  ) {}

  /** what the product page shows: average, count, how many of each star and the latest reviews (REQ-FB-4) */
  async forProduct(productId: number) {
    const visible = await this.reviews.find({ where: { product: { id: productId }, isHidden: false }, relations: { customer: true }, order: { updatedAt: 'DESC' } });
    const count = visible.length;
    const average = count ? Math.round((visible.reduce((a, r) => a + r.rating, 0) / count) * 10) / 10 : 0;
    const stars = [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: visible.filter((r) => r.rating === s).length }));
    return { average, count, stars, items: visible.slice(0, 20).map((r) => this.view(r)) };
  }

  /** delivered orders of this customer that contain the product, with the review already written (if any) */
  async eligible(customerId: number, productId: number) {
    const orders = await this.deliveredOrdersWith(customerId, productId);
    const mine = await this.reviews.find({ where: { customer: { id: customerId }, product: { id: productId } }, relations: { order: true } });
    return orders.map((o) => {
      const r = mine.find((m) => m.order.id === o.id);
      return { orderNumber: o.orderNumber, review: r ? { rating: r.rating, comment: r.comment } : null };
    });
  }

  /** one review per product per order; writing again edits the old one (REQ-FB-1, REQ-FB-3) */
  async save(customerId: number, dto: { productId: number; orderNumber?: string; rating: number; comment?: string }) {
    const orders = await this.deliveredOrdersWith(customerId, dto.productId);
    if (!orders.length) throw new BadRequestException('You can review only products you have received.');
    const order = dto.orderNumber ? orders.find((o) => o.orderNumber === dto.orderNumber) : orders[0];
    if (!order) throw new BadRequestException('You can review only products you have received.');
    const old = await this.reviews.findOne({ where: { product: { id: dto.productId }, order: { id: order.id } } });
    await this.reviews.save({ ...(old ?? {}), product: { id: dto.productId }, customer: { id: customerId }, order: { id: order.id }, rating: dto.rating, comment: dto.comment?.trim() || '' });
    await this.recalc(dto.productId);
    return this.forProduct(dto.productId);
  }

  // ---------- staff ----------

  async list(query: { q?: string; status?: string; page?: string }) {
    const { page, pageSize, skip, take } = paging(query);
    const qb = this.reviews.createQueryBuilder('r').leftJoinAndSelect('r.product', 'p').leftJoinAndSelect('r.customer', 'c').leftJoinAndSelect('r.order', 'o')
      .orderBy('r.createdAt', 'DESC').skip(skip).take(take);
    if (query.status === 'hidden') qb.andWhere('r.isHidden = true');
    if (query.status === 'visible') qb.andWhere('r.isHidden = false');
    const q = query.q?.trim();
    if (q) qb.andWhere(new Brackets((w) => w.where('p.name ILIKE :q', { q: `%${q}%` }).orWhere('r.comment ILIKE :q', { q: `%${q}%` })));
    const [rows, total] = await qb.getManyAndCount();
    return { items: rows.map((r) => ({ ...this.view(r), isHidden: r.isHidden, product: { id: r.product.id, name: r.product.name }, orderNumber: r.order?.orderNumber })), total, page, pageSize };
  }

  async setHidden(me: AuthUser, id: number, hidden: boolean) {
    const r = await this.reviews.findOne({ where: { id }, relations: { product: true } });
    if (!r) throw new NotFoundException('Review not found.');
    await this.reviews.update(id, { isHidden: hidden });
    await this.recalc(r.product.id);
    await this.activity.log(me.id, hidden ? 'Review hidden' : 'Review shown', 'review', id, `${r.rating} stars on ${r.product.name}`);
    return { ok: true };
  }

  private deliveredOrdersWith(customerId: number, productId: number) {
    return this.orders.createQueryBuilder('o').innerJoin('o.items', 'i', 'i.productId = :pid', { pid: productId })
      .where('o.customerId = :cid AND o.status = :s', { cid: customerId, s: 'delivered' }).orderBy('o.placedAt', 'DESC').getMany();
  }

  // the average and count are stored on the product so product cards can show stars without extra queries
  private async recalc(productId: number) {
    const row = await this.reviews.createQueryBuilder('r').select('COALESCE(AVG(r.rating), 0)', 'avg').addSelect('COUNT(*)', 'n')
      .where('r.productId = :id AND r.isHidden = false', { id: productId }).getRawOne();
    await this.products.update(productId, { ratingAvg: Math.round(Number(row.avg) * 100) / 100, ratingCount: Number(row.n) });
  }

  private view(r: Review) {
    const c = r.customer;
    // show first name and the first letter of the last name only
    return { id: r.id, rating: r.rating, comment: r.comment, author: c ? `${c.firstName} ${c.lastName.charAt(0)}.` : 'Customer', date: r.updatedAt };
  }
}
