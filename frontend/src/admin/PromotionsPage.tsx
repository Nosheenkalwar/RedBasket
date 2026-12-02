import { useEffect, useState } from 'react';
import { Megaphone, Plus } from 'lucide-react';
import { staffApi } from '../lib/api';
import type { Page, Promotion } from '../lib/types';
import { useToast } from '../context/Toast';
import { useConfirm } from '../context/Confirm';
import { Empty, Modal } from '../components/ui';
import { Field } from '../components/fields';
import Dropdown from '../components/Dropdown';

type Cat = { id: number; name: string; subcategories: { id: number; name: string }[] };
type Prod = { id: number; name: string; sku: string };

const PILL: Record<Promotion['status'], string> = { active: 'bg-ok-soft text-ok', scheduled: 'bg-[#DCE4EA] text-[#3D5870]', expired: 'bg-tint text-ink-2', ended: 'bg-noir text-cotton' };
const TYPE_LABEL = { product: 'One product', category: 'Category', code: 'Promo code' };
const fmt = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
// datetime-local needs "2026-11-30T14:00" in local time
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** discounts on a product or category, promo codes, and the pop-up shown to customers (REQ-PROMO) */
export default function PromotionsPage() {
  const toast = useToast();
  const ask = useConfirm();
  const [list, setList] = useState<Promotion[] | null>(null);
  const [editing, setEditing] = useState<Promotion | 'new' | null>(null);
  const load = () => staffApi<Promotion[]>('/admin/promotions').then(setList).catch((e) => toast(e.message, true));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const end = async (p: Promotion) => {
    if (!(await ask({ title: `End ${p.name} now?`, text: 'Prices go back to normal straight away and the pop-up stops showing.', yes: 'End promotion', danger: true }))) return;
    try { await staffApi(`/admin/promotions/${p.id}/end`, { method: 'POST' }); toast(`${p.name} ended`); load(); } catch (e) { toast((e as Error).message, true); }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[70ch] text-ink-2">A promotion lowers the price of one product or a whole category, or gives a promo code for checkout. Turn on the pop-up to show it when customers open the store.</p>
        <button className="btn" onClick={() => setEditing('new')}><Plus size={17} /> Add promotion</button>
      </div>
      {list?.length === 0 && <Empty icon={<Megaphone size={30} />} title="No promotions yet" text="Add your first promotion to show offers in the store." />}
      {!!list?.length && (
        <div className="overflow-x-auto rounded-xl border-[1.5px] border-line bg-card">
          <table className="w-full border-collapse text-sm">
            <thead><tr>{['Promotion', 'Applies to', 'Discount', 'Runs', 'Pop-up', 'Status', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td className="td font-bold">{p.name}</td>
                  <td className="td">{TYPE_LABEL[p.type]}: {p.product?.name || p.category?.name || <b className="tracking-wider">{p.code}</b>}{p.type === 'code' && p.minOrder > 0 && <small className="block text-ink-2">min. order Rs. {Number(p.minOrder).toLocaleString('en-US')}</small>}</td>
                  <td className="td font-bold text-cherry">{p.discountPercent}%</td>
                  <td className="td whitespace-nowrap text-ink-2">{fmt(p.startsAt)}<br />to {fmt(p.endsAt)}</td>
                  <td className="td">{p.showPopup ? 'Yes' : 'No'}</td>
                  <td className="td"><span className={`pill capitalize ${PILL[p.status]}`}>{p.status}</span></td>
                  <td className="td"><div className="flex justify-end gap-1.5">
                    {(p.status === 'active' || p.status === 'scheduled') && <>
                      <button className="rounded-md border-[1.5px] border-line bg-cotton px-2.5 py-1 text-[12.5px] font-semibold hover:border-noir" onClick={() => setEditing(p)}>Edit</button>
                      <button className="rounded-md border-[1.5px] border-line bg-cotton px-2.5 py-1 text-[12.5px] font-semibold text-cherry hover:border-cherry" onClick={() => end(p)}>End now</button>
                    </>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <PromotionForm promo={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </>
  );
}

function PromotionForm({ promo, onClose, onSaved }: { promo: Promotion | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [cats, setCats] = useState<Cat[]>([]);
  const [prods, setProds] = useState<Prod[]>([]);
  const now = new Date();
  const [v, setV] = useState({
    name: promo?.name || '', type: promo?.type || 'category', discountPercent: String(promo?.discountPercent || ''),
    productId: String(promo?.product?.id || ''), categoryId: String(promo?.category?.id || ''), code: promo?.code || '', minOrder: String(promo?.minOrder || ''),
    startsAt: local(promo ? new Date(promo.startsAt) : now), endsAt: local(promo ? new Date(promo.endsAt) : new Date(now.getTime() + 7 * 86400000)),
    showPopup: promo?.showPopup ?? false, popupTitle: promo?.popupTitle || '', popupText: promo?.popupText || '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const set = (k: keyof typeof v, val: string | boolean) => { setV({ ...v, [k]: val }); setErrors({ ...errors, [k]: '' }); };

  useEffect(() => {
    staffApi<Cat[]>('/admin/categories').then(setCats).catch(() => {});
    staffApi<Page<Prod>>('/admin/products?pageSize=100&status=active').then((r) => setProds(r.items)).catch(() => {});
  }, []);

  const save = async () => {
    const e: Record<string, string> = {};
    const d = Number(v.discountPercent);
    if (v.name.trim().length < 3) e.name = 'Name must be 3 to 60 characters.';
    if (!Number.isInteger(d) || d < 1 || d > 90) e.discountPercent = 'Discount must be between 1% and 90%.';
    if (v.type === 'product' && !v.productId) e.productId = 'Choose the product.';
    if (v.type === 'category' && !v.categoryId) e.categoryId = 'Choose the category.';
    if (v.type === 'code' && !/^[A-Z0-9]{4,15}$/.test(v.code)) e.code = 'Use 4 to 15 capital letters or numbers.';
    if (new Date(v.endsAt) <= new Date(v.startsAt)) e.endsAt = 'The end must be after the start.';
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await staffApi(promo ? `/admin/promotions/${promo.id}` : '/admin/promotions', { method: promo ? 'PUT' : 'POST', body: {
        name: v.name.trim(), type: v.type, discountPercent: d,
        ...(v.type === 'product' && { productId: Number(v.productId) }), ...(v.type === 'category' && { categoryId: Number(v.categoryId) }),
        ...(v.type === 'code' && { code: v.code, minOrder: Number(v.minOrder) || 0 }),
        startsAt: new Date(v.startsAt).toISOString(), endsAt: new Date(v.endsAt).toISOString(),
        showPopup: v.showPopup, popupTitle: v.popupTitle.trim() || undefined, popupText: v.popupText.trim() || undefined,
      } });
      toast(promo ? 'Promotion updated' : 'Promotion added');
      onSaved();
    } catch (err) {
      setServerError((err as Error).message);
    }
  };

  return (
    <Modal title={promo ? `Edit ${promo.name}` : 'Add promotion'} onClose={onClose} wide>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <Field label="Name" placeholder="Dairy Week" value={v.name} onChange={(e) => set('name', e.target.value.slice(0, 60))} error={errors.name} />
        <Dropdown label="Type" value={v.type} onChange={(t) => set('type', t)}
          options={[{ value: 'category', label: 'Discount on a category' }, { value: 'product', label: 'Discount on one product' }, { value: 'code', label: 'Promo code at checkout' }]} />
        {v.type === 'product' && <Dropdown className="sm:col-span-2" label="Product" placeholder="Choose a product" searchable value={v.productId} onChange={(x) => set('productId', x)} error={errors.productId}
          options={prods.map((p) => ({ value: String(p.id), label: p.name, hint: p.sku }))} />}
        {v.type === 'category' && <Dropdown className="sm:col-span-2" label="Category" placeholder="Choose a category" searchable value={v.categoryId} onChange={(x) => set('categoryId', x)} error={errors.categoryId}
          options={cats.flatMap((c) => [{ value: String(c.id), label: `All ${c.name}`, group: c.name }, ...c.subcategories.map((s) => ({ value: String(s.id), label: s.name, group: c.name }))])} />}
        {v.type === 'code' && <>
          <Field label="Promo code" placeholder="WELCOME10" value={v.code} onChange={(e) => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15))} error={errors.code} />
          <Field label="Minimum order (Rs.)" inputMode="numeric" placeholder="1000" value={v.minOrder} onChange={(e) => set('minOrder', e.target.value.replace(/\D/g, '').slice(0, 6))} />
        </>}
        <Field label="Discount (%)" inputMode="numeric" placeholder="20" value={v.discountPercent} onChange={(e) => set('discountPercent', e.target.value.replace(/\D/g, '').slice(0, 2))} error={errors.discountPercent} />
        <span />
        <Field label="Starts" type="datetime-local" value={v.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
        <Field label="Ends" type="datetime-local" value={v.endsAt} onChange={(e) => set('endsAt', e.target.value)} error={errors.endsAt} />
      </div>
      <label className="mt-4 flex items-center gap-2.5 text-sm font-semibold"><input type="checkbox" checked={v.showPopup} onChange={(e) => set('showPopup', e.target.checked)} /> Show as a pop-up when customers open the store</label>
      {v.showPopup && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Pop-up title (optional)" placeholder="Fresh dairy, 20% off" value={v.popupTitle} onChange={(e) => set('popupTitle', e.target.value.slice(0, 60))} />
          <Field label="Pop-up text (optional)" placeholder="Milk, yogurt and cheese this week only" value={v.popupText} onChange={(e) => set('popupText', e.target.value.slice(0, 160))} />
        </div>
      )}
      {serverError && <p className="mt-3 text-sm font-semibold text-cherry">{serverError}</p>}
      <div className="mt-5 flex justify-end gap-2.5"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{promo ? 'Save changes' : 'Add promotion'}</button></div>
    </Modal>
  );
}
