import { useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { api, uploadFile } from '../lib/api';
import { rs } from '../lib/format';
import type { Order } from '../lib/types';
import { useToast } from '../context/Toast';
import { Modal } from './ui';
import { Tick } from './Tick';
import Dropdown from './Dropdown';

const REASONS = ['Damaged', 'Wrong item', 'Expired', 'Not needed', 'Other'];

/** choose items, quantity, type and reason for a delivered order (REQ-RET-1 to REQ-RET-5) */
export default function ReturnForm({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [type, setType] = useState<'return' | 'exchange'>('return');
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const toggle = (id: number, max: number, on: boolean) => setPicked((p) => { const n = { ...p }; if (on) n[id] = max ? 1 : 0; else delete n[id]; return n; });
  const upload = async (f?: File) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return setError('The photo must be 2 MB or smaller.');
    try { setPhoto((await uploadFile<{ url: string }>('/returns/photo', f)).url); setError(''); } catch (e) { setError((e as Error).message); }
  };
  const submit = async () => {
    const items = Object.entries(picked).map(([id, quantity]) => ({ orderItemId: Number(id), quantity }));
    if (!items.length || !reason) return setError('Please select at least one item and a reason.');
    if (!photo) return setError('Please add a photo of the item.');
    if (!comment) return setError('Please add a comment as further information is required.');
    setBusy(true);
    try {
      await api(`/orders/${order.orderNumber}/returns`, { method: 'POST', body: { type, reason, comment: comment || undefined, photoUrl: photo || undefined, items } });
      toast('Your request has been submitted.');
      onDone();
    } catch (e) {
      setError((e as Error).message || 'Your request could not be submitted. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Return or exchange: ${order.orderNumber}`} onClose={onClose} wide>
      <div className="mt-1 rounded-lg bg-tint px-3.5 py-2.5 text-[13px] text-ink-2">
        <b className="text-noir">Our policy:</b> you can return or exchange items within 7 days of delivery if they are unused and in their original packing.
        Fresh and frozen food can only be returned if it arrived damaged, spoiled or wrong. We pick the item up from your door.
      </div>
      <h4 className="mb-2 mt-4 text-sm font-bold">1. Which items?</h4>
      <div className="divide-y divide-line rounded-xl border-[1.5px] border-line bg-card">
        {order.items?.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
            <Tick checked={i.id in picked} onChange={(on) => toggle(i.id, i.quantity, on)} label={<span><b>{i.name}</b> <small className="text-ink-3">{i.size && `Size ${i.size}, `}{i.unit}, {rs(i.unitPrice)}</small></span>} />
            {i.id in picked && i.quantity > 1 && (
              <label className="ml-auto flex items-center gap-2 text-sm">Qty
                <Dropdown className="w-24" ariaLabel="Quantity" value={String(picked[i.id])} onChange={(v) => setPicked({ ...picked, [i.id]: Number(v) })}
                  options={Array.from({ length: i.quantity }, (_, k) => ({ value: String(k + 1), label: String(k + 1) }))} /></label>
            )}
          </div>
        ))}
      </div>
      <h4 className="mb-2 mt-4 text-sm font-bold">2. Return or exchange?</h4>
      <div className="flex gap-2">
        {(['return', 'exchange'] as const).map((t) => (
          <button key={t} onClick={() => setType(t)} className={`flex-1 rounded-xl border-[1.5px] px-3 py-2.5 text-left text-sm ${type === t ? 'border-cherry bg-[#F6E9E4]' : 'border-line bg-card hover:border-noir'}`}>
            <b className="block">{t === 'return' ? 'Return' : 'Exchange'}</b><span className="text-ink-2">{t === 'return' ? 'Get your money back' : 'Get the same item again'}</span>
          </button>
        ))}
      </div>
      <h4 className="mb-2 mt-4 text-sm font-bold">3. Why?</h4>
      <div className="flex flex-wrap gap-2">
        {REASONS.map((r) => <button key={r} onClick={() => setReason(r)} className={`rounded-full border-[1.5px] px-3.5 py-1.5 text-sm font-semibold ${reason === r ? 'border-cherry bg-cherry text-cotton' : 'border-line bg-card hover:border-noir'}`}>{r}</button>)}
      </div>
      <label className="mt-4 flex flex-col gap-1.5"><span className="label">Comment (Required)</span>
        <textarea className="input min-h-[80px]" maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Tell us what went wrong" /></label>
      <div className="mt-3 flex items-center gap-3">
        <label className="btn-ghost btn-sm cursor-pointer"><ImagePlus size={15} /> {photo ? 'Change photo' : 'Add a photo (required)'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} /></label>
        {photo && <img src={photo} alt="Your photo" className="h-12 w-12 rounded-lg border border-line object-cover" />}
      </div>
      {error && <p className="mt-3 text-sm font-semibold text-cherry">{error}</p>}
      <div className="mt-5 flex gap-2.5"><button className="btn" disabled={busy} onClick={submit}>{busy ? 'Sending…' : 'Submit request'}</button><button className="btn-ghost" onClick={onClose}>Cancel</button></div>
    </Modal>
  );
}
