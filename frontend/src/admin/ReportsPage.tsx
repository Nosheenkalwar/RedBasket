import { useEffect, useState } from 'react';
import { staffApi, query } from '../lib/api';
import { rs } from '../lib/format';
import { useToast } from '../context/Toast';
import { useStaff } from '../context/Staff';
import { BarChart, ChartBox, DonutChart, LineChart } from '../components/Charts';
import { Field } from '../components/fields';

type Sales = { from: string; to: string; total: { orders: number; revenue: number }; byDay: { date: string; orders: number; revenue: number }[];
  byCategory: { category: string; units: number; revenue: number }[]; byProduct: { name: string; units: number; revenue: number }[] };
type Stock = { sku: string; name: string; category: string; stock: number; reorderPoint: number; value: number; status: string };
type Inventory = { from: string; to: string; totalValue: number; byStatus: { status: string; count: number }[]; byCategory: { category: string; value: number; units: number }[];
  stock: Stock[]; movements: { type: string; entries: number; change: number }[]; dead: { sku: string; name: string; stock: number }[] };

const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const ago = (n: number) => day(new Date(Date.now() - (n - 1) * 86400000));
const short = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const MOVE: Record<string, string> = { stock_in: 'Stock in', correction: 'Correction', sale: 'Sale', cancellation: 'Cancelled order', return: 'Return', damaged: 'Damaged', exchange: 'Exchange' };

/** sales and inventory reports with charts; each role sees only its own report (REQ-RPT, REQ-DSH-7) */
export default function ReportsPage() {
  const { staff } = useStaff();
  const role = staff!.role;
  const tabs = [
    ...(['SUPER_ADMIN', 'SUB_ADMIN', 'SALES_STAFF'].includes(role) ? [['sales', 'Sales report']] : []),
    ...(['SUPER_ADMIN', 'SUB_ADMIN', 'INVENTORY_STAFF'].includes(role) ? [['inventory', 'Inventory report']] : []),
  ] as [string, string][];
  const [tab, setTab] = useState(tabs[0][0]);
  const [range, setRange] = useState({ from: ago(30), to: day(new Date()) });
  const preset = (n: number) => setRange({ from: ago(n), to: day(new Date()) });

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex gap-1 rounded-xl border-[1.5px] border-line bg-card p-1">
          {tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold ${tab === k ? 'bg-noir text-cotton' : 'hover:bg-tint'}`}>{l}</button>)}
        </div>
        <div className="ml-auto flex flex-wrap items-end gap-2">
          {[7, 30, 90].map((n) => <button key={n} className="btn-ghost btn-sm" onClick={() => preset(n)}>Last {n} days</button>)}
          <Field className="w-40" label="From" type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} />
          <Field className="w-40" label="To" type="date" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} />
        </div>
      </div>
      {tab === 'sales' ? <SalesReport range={range} /> : <InventoryReport range={range} />}
    </>
  );
}

const Card = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
  <div className="rounded-xl border-[1.5px] border-line bg-card p-4"><small className="block text-[12.5px] font-semibold text-ink-2">{label}</small>
    <b className="my-1 block text-2xl tabular-nums">{value}</b>{hint && <span className="text-[13px] text-ink-2">{hint}</span>}</div>
);

function SalesReport({ range }: { range: { from: string; to: string } }) {
  const toast = useToast();
  const [d, setD] = useState<Sales | null>(null);
  useEffect(() => { staffApi<Sales>('/admin/reports/sales' + query(range)).then(setD).catch((e) => toast(e.message, true)); }, [range, toast]);
  if (!d) return <p className="py-10 text-center text-ink-2">Loading report…</p>;
  const units = d.byProduct.reduce((a, p) => a + p.units, 0);
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
        <Card label="Revenue" value={rs(d.total.revenue)} hint={`${short(d.from)} to ${short(d.to)}`} />
        <Card label="Orders" value={String(d.total.orders)} hint="Cancelled orders not counted" />
        <Card label="Average order" value={rs(d.total.orders ? d.total.revenue / d.total.orders : 0)} />
        <Card label="Items sold" value={String(units)} hint={`${d.byProduct.length} different products`} />
      </div>
      <ChartBox title="Revenue by day" h={280}><LineChart labels={d.byDay.map((x) => short(x.date))} data={d.byDay.map((x) => x.revenue)} label="Revenue" /></ChartBox>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartBox title="Revenue by category"><BarChart labels={d.byCategory.map((c) => c.category)} data={d.byCategory.map((c) => c.revenue)} label="Revenue" isMoney /></ChartBox>
        <ChartBox title="Top 10 products (units)"><BarChart horizontal labels={d.byProduct.slice(0, 10).map((p) => p.name)} data={d.byProduct.slice(0, 10).map((p) => p.units)} label="Units" /></ChartBox>
      </div>
      <Table head={['Product', 'Units sold', 'Revenue']} rows={d.byProduct.map((p) => [p.name, String(p.units), rs(p.revenue)])} empty="No sales in this period." />
    </>
  );
}

function InventoryReport({ range }: { range: { from: string; to: string } }) {
  const toast = useToast();
  const [d, setD] = useState<Inventory | null>(null);
  useEffect(() => { staffApi<Inventory>('/admin/reports/inventory' + query(range)).then(setD).catch((e) => toast(e.message, true)); }, [range, toast]);
  if (!d) return <p className="py-10 text-center text-ink-2">Loading report…</p>;
  const count = (s: string) => d.byStatus.find((x) => x.status === s)?.count ?? 0;
  const attention = d.stock.filter((s) => s.status !== 'In stock').sort((a, b) => a.stock - b.stock);
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
        <Card label="Stock value (at cost)" value={rs(d.totalValue)} hint={`${d.stock.length} products`} />
        <Card label="Low stock" value={String(count('Low stock'))} hint="At or below reorder point" />
        <Card label="Out of stock" value={String(count('Out of stock'))} hint="Need stock-in" />
        <Card label="Dead stock" value={String(d.dead.length)} hint="Nothing sold in 60 days" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
        <ChartBox title="Products by stock level"><DonutChart labels={d.byStatus.map((s) => s.status)} data={d.byStatus.map((s) => s.count)} /></ChartBox>
        <ChartBox title="Stock value by category"><BarChart labels={d.byCategory.map((c) => c.category)} data={d.byCategory.map((c) => Math.round(c.value))} label="Value" isMoney /></ChartBox>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div><h4 className="mb-2 font-bold">Stock movements in this period</h4>
          <Table head={['Type', 'Entries', 'Units']} rows={d.movements.map((m) => [MOVE[m.type] || m.type, String(m.entries), (m.change > 0 ? '+' : '') + m.change])} empty="No movements in this period." /></div>
        <div><h4 className="mb-2 font-bold">Dead stock</h4>
          <Table head={['Product', 'SKU', 'In stock']} rows={d.dead.map((x) => [x.name, x.sku, String(x.stock)])} empty="Every product sold in the last 60 days." /></div>
      </div>
      <div><h4 className="mb-2 font-bold">Needs attention</h4>
        <Table head={['Product', 'SKU', 'Category', 'In stock', 'Reorder point', 'Status']} rows={attention.map((s) => [s.name, s.sku, s.category, String(s.stock), String(s.reorderPoint), s.status])} empty="All products have enough stock." /></div>
    </>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: string[][]; empty: string }) {
  return (
    <div className="max-h-[420px] overflow-auto rounded-xl border-[1.5px] border-line bg-card">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-card"><tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`td ${j > 0 && /^[+\-\d.,Rs ]+$/.test(c) ? 'tabular-nums' : ''}`}>{c}</td>)}</tr>)}
          {rows.length === 0 && <tr><td colSpan={head.length} className="td py-6 text-center text-ink-2">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
