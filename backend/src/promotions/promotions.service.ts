import { BadRequestException, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, MoreThan, IsNull, Repository } from 'typeorm';
import { Promotion } from '../entities/promotion.entity';
import { Product } from '../entities/product.entity';
import { Category } from '../entities/category.entity';
import { ActivityService } from '../activity/activity.service';
import { AuthUser } from '../common/auth';
import { setActivePromotions } from '../common/pricing';
import { PromotionDto } from './dto';

export type PromoStatus = 'scheduled' | 'active' | 'expired' | 'ended';

@Injectable()
export class PromotionsService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout;

  constructor(
    @InjectRepository(Promotion) private promos: Repository<Promotion>,
    @InjectRepository(Product) private products: Repository<Product>,
    @InjectRepository(Category) private categories: Repository<Category>,
    private activity: ActivityService,
  ) {}

  // promotions start and stop on their own dates (REQ-PRM-3): the running list is reloaded every minute
  onModuleInit() {
    this.refresh();
    this.timer = setInterval(() => this.refresh().catch(() => null), 60_000);
  }
  onModuleDestroy() { clearInterval(this.timer); }

  status(p: Promotion, now = new Date()): PromoStatus {
    if (p.endedAt) return 'ended';
    if (p.startsAt > now) return 'scheduled';
    if (p.endsAt <= now) return 'expired';
    return 'active';
  }

  private running() {
    const now = new Date();
    return this.promos.find({ where: { startsAt: LessThanOrEqual(now), endsAt: MoreThan(now), endedAt: IsNull() }, relations: { product: true, category: { parent: true } }, order: { createdAt: 'DESC' } });
  }

  async refresh() {
    const list = await this.running();
    setActivePromotions(list.filter((p) => p.type !== 'code').map((p) => ({
      id: p.id, name: p.name, discountPercent: p.discountPercent, productId: p.product?.id ?? null, categoryId: p.category?.id ?? null,
    })));
  }

  /** what the store shows: the pop-up (once per session, decided in the browser) and the running offers */
  async active() {
    const list = (await this.running()).map((p) => this.view(p));
    return { popup: list.find((p) => p.showPopup) ?? null, offers: list };
  }

  async list() {
    const rows = await this.promos.find({ relations: { product: true, category: { parent: true } }, order: { createdAt: 'DESC' } });
    return rows.map((p) => this.view(p));
  }

  async create(me: AuthUser, dto: PromotionDto) {
    const p = await this.promos.save(await this.build(new Promotion(), dto));
    await this.activity.log(me.id, 'Promotion added', 'promotion', p.id, `${p.name} (${p.discountPercent}% off)`);
    await this.refresh();
    return this.list();
  }

  async update(me: AuthUser, id: number, dto: PromotionDto) {
    const p = await this.promos.findOneBy({ id });
    if (!p) throw new NotFoundException('Promotion not found.');
    await this.promos.save(await this.build(p, dto));
    await this.activity.log(me.id, 'Promotion edited', 'promotion', id, p.name);
    await this.refresh();
    return this.list();
  }

  async end(me: AuthUser, id: number) {
    const p = await this.promos.findOneBy({ id });
    if (!p) throw new NotFoundException('Promotion not found.');
    if (this.status(p) !== 'active' && this.status(p) !== 'scheduled') throw new BadRequestException('This promotion has already finished.');
    await this.promos.update(id, { endedAt: new Date() });
    await this.activity.log(me.id, 'Promotion ended', 'promotion', id, p.name);
    await this.refresh();
    return this.list();
  }

  /** checks a promo code at checkout; the discount is taken from the item subtotal */
  async applyCode(raw: string | undefined, subtotal: number) {
    const code = raw?.trim().toUpperCase();
    if (!code) return null;
    const p = (await this.running()).find((x) => x.type === 'code' && x.code === code);
    if (!p) throw new BadRequestException('This promo code is not valid or has expired.');
    if (subtotal < p.minOrder) throw new BadRequestException(`Add Rs. ${(p.minOrder - subtotal).toLocaleString('en-US')} more to use ${code}.`);
    return { code, percent: p.discountPercent, amount: Math.round((subtotal * p.discountPercent) / 100), name: p.name };
  }

  private async build(p: Promotion, dto: PromotionDto) {
    const start = new Date(dto.startsAt), end = new Date(dto.endsAt);
    if (end <= start) throw new BadRequestException('End date must be after start date.');
    p.name = dto.name.trim(); p.type = dto.type; p.discountPercent = dto.discountPercent;
    p.startsAt = start; p.endsAt = end; p.showPopup = dto.showPopup;
    p.popupTitle = dto.popupTitle?.trim() || ''; p.popupText = dto.popupText?.trim() || '';
    p.minOrder = dto.type === 'code' ? dto.minOrder ?? 0 : 0;
    p.product = null; p.category = null; p.code = null;
    if (dto.type === 'product') {
      const prod = dto.productId ? await this.products.findOneBy({ id: dto.productId }) : null;
      if (!prod) throw new BadRequestException('Choose the product for this discount.');
      p.product = prod;
    }
    if (dto.type === 'category') {
      const cat = dto.categoryId ? await this.categories.findOneBy({ id: dto.categoryId }) : null;
      if (!cat) throw new BadRequestException('Choose the category for this discount.');
      p.category = cat;
    }
    if (dto.type === 'code') {
      if (!dto.code) throw new BadRequestException('Enter a promo code, for example SAVE10.');
      const clash = (await this.running()).find((x) => x.code === dto.code && x.id !== p.id);
      if (clash) throw new BadRequestException('Another running promotion already uses this code.');
      p.code = dto.code;
    }
    return p;
  }

  view(p: Promotion) {
    // where "Shop Now" takes the customer
    const c = p.category;
    const link = p.product ? `/p/${p.product.id}` : c ? (c.parent ? `/c/${c.parent.id}?sub=${c.id}` : `/c/${c.id}`) : '/';
    return {
      id: p.id, name: p.name, type: p.type, discountPercent: p.discountPercent, code: p.code, minOrder: p.minOrder,
      startsAt: p.startsAt, endsAt: p.endsAt, showPopup: p.showPopup, popupTitle: p.popupTitle, popupText: p.popupText,
      product: p.product ? { id: p.product.id, name: p.product.name, imageUrl: p.product.imageUrl } : null,
      category: c ? { id: c.id, name: c.parent ? `${c.parent.name} › ${c.name}` : c.name } : null,
      status: this.status(p), link,
    };
  }
}
