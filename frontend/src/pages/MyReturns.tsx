import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { dateTime, rs } from '../lib/format';
import type { ReturnRequest } from '../lib/types';
import { Empty, Spinner } from '../components/ui';

export const RETURN_PILL: Record<ReturnRequest['status'], string> = {
  requested: 'bg-warn-soft text-warn', approved: 'bg-[#DCE4EA] text-[#3D5870]', rejected: 'bg-noir text-cotton', completed: 'bg-ok-soft text-ok',
};

/** the customer follows each return or exchange request (REQ-RET-6) */
export default function MyReturns() {
  const [list, setList] = useState<ReturnRequest[] | null>(null);
  useEffect(() => {
    api<ReturnRequest[]>('/returns').then(setList).catch(() => setList([]));
  }, []);
  if (!list) return <Spinner />;
  return (
    <>
      <h1 className="display text-[clamp(28px,3.6vw,38px)]">Returns and exchanges</h1>
      <p className="mb-4 mt-1 text-ink-2">Start a request from My orders within 7 days of delivery, then follow it here.</p>
      {list.length === 0 && <Empty icon={<RotateCcw size={30} />} title="No requests yet" text="Your return and exchange requests will show up here." />}
      <div className="flex flex-col gap-3">
        {list.map((r) => (
          <div key={r.id} className="panel p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <b>{r.type === 'return' ? 'Return' : 'Exchange'} for {r.order.orderNumber}</b>
              <span className={`pill ${RETURN_PILL[r.status]}`}>{r.statusLabel}</span>
              <span className="text-sm text-ink-2">{dateTime(r.createdAt)}</span>
              {r.type === 'return' && <span className="ml-auto font-bold tabular-nums">{rs(r.refundAmount)}</span>}
            </div>
            <ul className="mt-2 text-sm">{r.items.map((i) => <li key={i.id}>{i.quantity} × {i.name}{i.size && ` (size ${i.size})`}</li>)}</ul>
            <p className="mt-1 text-sm text-ink-2">Reason: {r.reason}{r.comment && `, “${r.comment}”`}</p>
            <ol className="mt-3 space-y-1.5 border-l-2 border-line pl-4 text-sm">
              {r.history.map((h, k) => <li key={k}><b className="capitalize">{h.status}</b> <span className="text-ink-3">{dateTime(h.at)}</span>{h.note && <span className="block text-ink-2">{h.note}</span>}</li>)}
            </ol>
            {r.replacementOrder && <p className="mt-2 text-sm font-semibold text-ok">Replacement order {r.replacementOrder} is on its way.</p>}
          </div>
        ))}
      </div>
    </>
  );
}
