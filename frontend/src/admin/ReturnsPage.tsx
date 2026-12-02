import { useEffect, useState } from 'react';
import { staffApi, query } from '../lib/api';
import { dateTime, rs } from '../lib/format';
import type { Page, ReturnRequest } from '../lib/types';
import { useToast } from '../context/Toast';
import { useStaff } from '../context/Staff';
import { Modal, Pager } from '../components/ui';
import { RETURN_PILL } from '../pages/MyReturns';

type Result = Page<ReturnRequest> & { counts: Partial<Record<ReturnRequest['status'], number>> };
const TABS: { key: ReturnRequest['status'] | ''; label: string }[] = [
  { key: '', label: 'All' }, { key: 'requested', label: 'New' }, { key: 'approved', label: 'Approved' }, { key: 'completed', label: 'Completed' }, { key: 'rejected', label: 'Rejected' },
];

/** Sales Staff decide on return and exchange requests; Inventory Staff mark the items received (REQ-HR) */
export default function ReturnsPage() {
  const toast = useToast();
  const [f, setF] = useState({ status: 'requested' as ReturnRequest['status'] | '', q: '', page: 1 });
  const [data, setData] = useState<Result | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const load = () => staffApi<Result>('/admin/returns' + query(f)).then(setData).catch((e) => toast(e.message, true));
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = data ? Object.values(data.counts).reduce((a, n) => a + (n || 0), 0) : 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => {
          const n = t.key ? data?.counts[t.key] || 0 : all;
          return (
            <button key={t.key} onClick={() => setF({ ...f, status: t.key, page: 1 })}
              className={`flex items-center gap-2 rounded-full border-[1.5px] px-3.5 py-1.5 text-[13.5px] font-semibold ${f.status === t.key ? 'border-noir bg-noir text-cotton' : 'border-line bg-card hover:border-noir'}`}>
              {t.label}<span className={`rounded-full px-1.5 text-xs ${f.status === t.key ? 'bg-cotton/20' : 'bg-tint'}`}>{n}</span>
            </button>
          );
        })}
        <input className="input ml-auto max-w-xs" type="search" placeholder="Order number or customer" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} aria-label="Search requests" />
      </div>
      <div className="overflow-x-auto rounded-xl border-[1.5px] border-line bg-card">
        <table className="w-full border-collapse text-sm">
          <thead><tr>{['Order', 'Customer', 'Type', 'Items', 'Reason', 'Value', 'Status', 'Requested'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody>
            {data?.items.map((r) => (
              <tr key={r.id} className="cursor-pointer hover:bg-cotton/60" onClick={() => setOpenId(r.id)}>
                <td className="td font-bold">{r.order.orderNumber}</td>
                <td className="td"><b className="block whitespace-nowrap">{r.customer?.name}</b><small className="text-ink-2">{r.customer?.phoneNumber.replace('+92', '0')}</small></td>
                <td className="td capitalize">{r.type}</td>
                <td className="td">{r.items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}</td>
                <td className="td">{r.reason}</td>
                <td className="td tabular-nums">{rs(r.items.reduce((a, i) => a + i.unitPrice * i.quantity, 0))}</td>
                <td className="td"><span className={`pill ${RETURN_PILL[r.status]}`}>{r.statusLabel}</span>{r.status === 'approved' && <small className="block text-ink-2">{r.itemsReceived ? 'Item received' : 'Waiting for item'}</small>}</td>
                <td className="td whitespace-nowrap text-ink-2">{dateTime(r.createdAt)}</td>
              </tr>
            ))}
            {data?.items.length === 0 && <tr><td colSpan={8} className="td py-10 text-center text-ink-2">No requests here.</td></tr>}
          </tbody>
        </table>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setF({ ...f, page })} />}
      {openId && <ReturnDetail id={openId} onClose={() => setOpenId(null)} onChanged={load} />}
    </>
  );
}

function ReturnDetail({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { staff } = useStaff();
  const role = staff!.role;
  const decides = role === 'SALES_STAFF' || role === 'SUPER_ADMIN';
  const [r, setR] = useState<ReturnRequest | null>(null);
  const [note, setNote] = useState('');
  const [cond, setCond] = useState<Record<number, 'good' | 'damaged'>>({});
  const [error, setError] = useState('');
  const [outOfStock, setOutOfStock] = useState(false);
  useEffect(() => { staffApi<ReturnRequest>(`/admin/returns/${id}`).then(setR).catch((e) => setError(e.message)); }, [id]);

  const act = async (path: string, body: object, msg: string) => {
    setError('');
    try {
      setR(await staffApi<ReturnRequest>(`/admin/returns/${id}/${path}`, { method: 'POST', body }));
      setNote('');
      toast(msg);
      onChanged();
    } catch (e) {
      const m = (e as Error).message;
      setError(m);
      if (m.startsWith('Replacement item is out of stock')) setOutOfStock(true);
    }
  };
  if (!r) return <Modal title="Request" onClose={onClose}><p className="py-8 text-center text-ink-2">{error || 'Loading…'}</p></Modal>;

  return (
    <Modal title={`${r.type === 'return' ? 'Return' : 'Exchange'} for ${r.order.orderNumber}`} onClose={onClose} wide>
      <div className="mt-2 flex flex-wrap items-center gap-2"><span className={`pill ${RETURN_PILL[r.status]}`}>{r.statusLabel}</span><span className="text-sm text-ink-2">Requested {dateTime(r.createdAt)}</span></div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-tint p-3.5 text-sm"><h4 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink-2">Customer</h4><b>{r.customer?.name}</b><br />{r.customer?.phoneNumber.replace('+92', '0')}</div>
        <div className="rounded-xl bg-tint p-3.5 text-sm"><h4 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink-2">Reason</h4><b>{r.reason}</b>{r.comment && <><br />“{r.comment}”</>}</div>
      </div>
      {r.photoUrl && <a href={r.photoUrl} target="_blank" rel="noreferrer"><img src={r.photoUrl} alt="Photo from the customer" className="mt-3 h-32 rounded-lg border border-line object-cover" /></a>}

      <div className="mt-4 divide-y divide-line rounded-xl border-[1.5px] border-line bg-card text-sm">
        {r.items.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
            <span className="flex-1">{i.quantity} × <b>{i.name}</b> <small className="text-ink-3">{i.size && `size ${i.size}, `}{rs(i.unitPrice * i.quantity)}</small></span>
            {i.condition && <span className={`pill ${i.condition === 'good' ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'}`}>{i.condition === 'good' ? 'Back in stock' : 'Damaged'}</span>}
            {r.status === 'approved' && !r.itemsReceived && (
              <span className="flex gap-1.5">
                {(['good', 'damaged'] as const).map((c) => (
                  <button key={c} onClick={() => setCond({ ...cond, [i.id]: c })}
                    className={`rounded-md border-[1.5px] px-2.5 py-1 text-[12.5px] font-semibold ${cond[i.id] === c ? 'border-cherry bg-cherry text-cotton' : 'border-line bg-cotton hover:border-noir'}`}>{c === 'good' ? 'Good' : 'Damaged'}</button>
                ))}
              </span>
            )}
          </div>
        ))}
      </div>

      <h4 className="mb-2 mt-4 text-sm font-bold">History</h4>
      <ol className="space-y-1.5 border-l-2 border-line pl-4 text-sm">
        {r.history.map((h, k) => <li key={k}><b className="capitalize">{h.status}</b> <span className="text-ink-3">{dateTime(h.at)}, {h.by}</span>{h.note && <span className="block text-ink-2">{h.note}</span>}</li>)}
      </ol>

      {r.status === 'requested' && decides && (
        <div className="mt-5 flex flex-wrap items-end gap-2.5 border-t border-dashed border-line pt-4">
          <label className="flex min-w-[220px] flex-1 flex-col gap-1.5"><span className="label">Note (needed when rejecting)</span>
            <input className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Rider will pick it up tomorrow" /></label>
          <button className="btn" onClick={() => act('approve', { note: note || undefined }, 'Request approved')}>Approve</button>
          <button className="btn-ghost" onClick={() => act('reject', { note }, 'Request rejected')}>Reject</button>
        </div>
      )}
      {r.status === 'approved' && !r.itemsReceived && (
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-dashed border-line pt-4">
          <span className="mr-auto text-sm text-ink-2">When the item reaches the store, choose Good or Damaged for each item.</span>
          <button className="btn" disabled={r.items.some((i) => !cond[i.id])} onClick={() => act('receive', { items: r.items.map((i) => ({ itemId: i.id, condition: cond[i.id] })) }, 'Items marked as received')}>Mark received</button>
        </div>
      )}
      {r.status === 'approved' && r.itemsReceived && decides && (
        <div className="mt-5 flex flex-wrap justify-end gap-2.5 border-t border-dashed border-line pt-4">
          {outOfStock && <button className="btn-ghost" onClick={() => act('complete', { convertToReturn: true }, 'Completed as a return')}>Complete as return instead</button>}
          <button className="btn" onClick={() => act('complete', {}, 'Request completed')}>{r.type === 'exchange' ? 'Complete and send replacement' : `Complete and refund ${rs(r.refundAmount)}`}</button>
        </div>
      )}
      {r.status === 'completed' && <p className="mt-3 text-sm font-semibold text-ok">{r.replacementOrder ? `Replacement order ${r.replacementOrder} created.` : `Refund of ${rs(r.refundAmount)} marked.`}</p>}
      {error && <p className="mt-3 text-sm font-semibold text-cherry">{error}</p>}
    </Modal>
  );
}
