import { Product } from '../entities/product.entity';

/**
 * Running product and category promotions, kept in memory so every product card can show its sale price
 * without an extra query. PromotionsService refreshes this list every minute and after every change.
 */
type ActivePromo = { id: number; name: string; discountPercent: number; productId: number | null; categoryId: number | null };
let active: ActivePromo[] = [];

export const setActivePromotions = (list: ActivePromo[]) => { active = list; };

/** the best running offer for a product: its own discount, its sub-category's or its main category's */
export function promoFor(p: Product): ActivePromo | null {
  const cats = [p.category?.id, p.category?.parent?.id].filter(Boolean);
  const hits = active.filter((a) => a.productId === p.id || (a.categoryId && cats.includes(a.categoryId)));
  return hits.sort((a, b) => b.discountPercent - a.discountPercent)[0] ?? null;
}

export const priceAfterPromo = (p: Product) => {
  const promo = promoFor(p);
  return promo ? Math.round((p.price * (100 - promo.discountPercent)) / 100) : p.price;
};
