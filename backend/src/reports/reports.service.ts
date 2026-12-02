import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

const PK = "AT TIME ZONE 'Asia/Karachi'";
const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

/** numbers for the dashboard charts and the sales / inventory reports (REQ-DSH-1 to REQ-DSH-3) */
@Injectable()
export class ReportsService {
  constructor(private db: DataSource) {}

  private range(from?: string, to?: string) {
    const end = to ? new Date(to + 'T23:59:59+05:00') : new Date();
    const start = from ? new Date(from + 'T00:00:00+05:00') : new Date(end.getTime() - 29 * 86_400_000);
    if (isNaN(+start) || isNaN(+end)) throw new BadRequestException('Choose valid dates.');
    if (start > end) throw new BadRequestException('Start date must be before end date.');
    if (end.getTime() - start.getTime() > 366 * 86_400_000) throw new BadRequestException('Please choose a range of one year or less.');
    return { start, end };
  }

  /** every day in the range, so the chart has no gaps on days without sales */
  private days(start: Date, end: Date) {
    const out: string[] = [];
    for (let t = new Date(day(start) + 'T12:00:00+05:00'); t <= end; t = new Date(t.getTime() + 86_400_000)) out.push(day(t));
    return out;
  }

  async salesTrend(from?: string, to?: string) {
    const { start, end } = this.range(from, to);
    const rows = await this.db.query(
      `SELECT to_char(o."placedAt" ${PK}, 'YYYY-MM-DD') AS d, COUNT(*)::int AS orders, COALESCE(SUM(o.total), 0)::float AS revenue
       FROM orders o WHERE o.status != 'cancelled' AND o.total > 0 AND o."placedAt" BETWEEN $1 AND $2 GROUP BY 1`, [start, end]);
    return this.days(start, end).map((d) => ({ date: d, orders: rows.find((r: { d: string }) => r.d === d)?.orders ?? 0, revenue: rows.find((r: { d: string }) => r.d === d)?.revenue ?? 0 }));
  }

  async topProducts(from?: string, to?: string, limit = 10) {
    const { start, end } = this.range(from, to);
    return this.db.query(
      `SELECT i."productName" AS name, SUM(i.quantity)::int AS units, SUM(i."lineTotal")::float AS revenue
       FROM order_items i JOIN orders o ON o.id = i."orderId"
       WHERE o.status != 'cancelled' AND o."placedAt" BETWEEN $1 AND $2 AND o.total > 0
       GROUP BY i."productName" ORDER BY units DESC LIMIT $3`, [start, end, limit]);
  }

  async sales(from?: string, to?: string) {
    const { start, end } = this.range(from, to);
    const byDay = await this.salesTrend(from, to);
    const byCategory = await this.db.query(
      `SELECT COALESCE(pc.name, c.name) AS category, SUM(i.quantity)::int AS units, SUM(i."lineTotal")::float AS revenue
       FROM order_items i JOIN orders o ON o.id = i."orderId" JOIN products p ON p.id = i."productId"
       JOIN categories c ON c.id = p."categoryId" LEFT JOIN categories pc ON pc.id = c."parentId"
       WHERE o.status != 'cancelled' AND o.total > 0 AND o."placedAt" BETWEEN $1 AND $2 GROUP BY 1 ORDER BY revenue DESC`, [start, end]);
    const byProduct = await this.topProducts(from, to, 100);
    const total = byDay.reduce((a, d) => ({ orders: a.orders + d.orders, revenue: a.revenue + d.revenue }), { orders: 0, revenue: 0 });
    return { from: day(start), to: day(end), total, byDay, byCategory, byProduct };
  }

  async inventory(from?: string, to?: string) {
    const { start, end } = this.range(from, to);
    const stock = await this.db.query(
      `SELECT p.sku, p.name, COALESCE(pc.name, c.name) AS category, inv."quantityOnHand"::int AS stock, inv."reorderPoint"::int AS "reorderPoint",
              COALESCE(p."costPrice", p.price)::float AS cost, (inv."quantityOnHand" * COALESCE(p."costPrice", p.price))::float AS value
       FROM products p JOIN inventory inv ON inv."productId" = p.id JOIN categories c ON c.id = p."categoryId" LEFT JOIN categories pc ON pc.id = c."parentId"
       ORDER BY value DESC`);
    const movements = await this.db.query(
      `SELECT m."movementType" AS type, COUNT(*)::int AS entries, SUM(m."quantityChange")::int AS change
       FROM stock_movements m WHERE m."createdAt" BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 1`, [start, end]);
    // in stock but nothing sold for 60 days
    const dead = await this.db.query(
      `SELECT p.sku, p.name, inv."quantityOnHand"::int AS stock FROM products p JOIN inventory inv ON inv."productId" = p.id
       WHERE inv."quantityOnHand" > 0 AND NOT EXISTS (SELECT 1 FROM sales_history s WHERE s."productId" = p.id AND s."salesDate" >= (now() - interval '60 days')::date)
       ORDER BY p.name`);
    const status = (s: { stock: number; reorderPoint: number }) => (s.stock === 0 ? 'Out of stock' : s.stock <= s.reorderPoint ? 'Low stock' : 'In stock');
    const items = stock.map((s: { stock: number; reorderPoint: number }) => ({ ...s, status: status(s) }));
    const byStatus = ['In stock', 'Low stock', 'Out of stock'].map((st) => ({ status: st, count: items.filter((i: { status: string }) => i.status === st).length }));
    const byCategory = Object.values(items.reduce((acc: Record<string, { category: string; value: number; units: number }>, i: { category: string; value: number; stock: number }) => {
      acc[i.category] ??= { category: i.category, value: 0, units: 0 };
      acc[i.category].value += i.value; acc[i.category].units += i.stock;
      return acc;
    }, {}));
    return { from: day(start), to: day(end), totalValue: items.reduce((a: number, i: { value: number }) => a + i.value, 0), byStatus, byCategory, stock: items, movements, dead };
  }
}
