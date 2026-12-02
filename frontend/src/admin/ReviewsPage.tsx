import { useEffect, useState } from 'react';
import { staffApi, query } from '../lib/api';
import { dateTime } from '../lib/format';
import type { Page } from '../lib/types';
import { useToast } from '../context/Toast';
import { Pager } from '../components/ui';
import Dropdown from '../components/Dropdown';
import { Stars } from '../components/ProductBits';

type Review = { id: number; rating: number; comment: string; author: string; date: string; isHidden: boolean; product: { id: number; name: string }; orderNumber?: string };

/** staff read every review and hide rude or spam ones (REQ-FB-5) */
export default function ReviewsPage() {
  const toast = useToast();
  const [f, setF] = useState({ q: '', status: '', page: 1 });
  const [data, setData] = useState<Page<Review> | null>(null);
  const load = () => staffApi<Page<Review>>('/admin/reviews' + query(f)).then(setData).catch((e) => toast(e.message, true));
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = async (r: Review) => {
    try {
      await staffApi(`/admin/reviews/${r.id}/${r.isHidden ? 'show' : 'hide'}`, { method: 'POST' });
      toast(r.isHidden ? 'Review is visible again' : 'Review hidden from the store');
      load();
    } catch (e) { toast((e as Error).message, true); }
  };
  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <input className="input max-w-xs" type="search" placeholder="Product or words in the review" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} aria-label="Search reviews" />
        <Dropdown className="w-48" ariaLabel="Visibility" value={f.status} onChange={(status) => setF({ ...f, status, page: 1 })}
          options={[{ value: '', label: 'Shown and hidden' }, { value: 'visible', label: 'Shown in store' }, { value: 'hidden', label: 'Hidden' }]} />
      </div>
      <div className="flex flex-col gap-2.5">
        {data?.items.map((r) => (
          <div key={r.id} className={`flex flex-wrap items-start gap-3 rounded-xl border-[1.5px] border-line bg-card p-4 ${r.isHidden ? 'opacity-60' : ''}`}>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} /><b>{r.product.name}</b>{r.isHidden && <span className="pill">Hidden</span>}</div>
              <p className="mt-1 text-sm">{r.comment || <i className="text-ink-3">No comment</i>}</p>
              <p className="mt-1 text-xs text-ink-3">{r.author}{r.orderNumber && `, order ${r.orderNumber}`}, {dateTime(r.date)}</p>
            </div>
            <button className="rounded-md border-[1.5px] border-line bg-cotton px-2.5 py-1 text-[12.5px] font-semibold hover:border-noir" onClick={() => toggle(r)}>{r.isHidden ? 'Show' : 'Hide'}</button>
          </div>
        ))}
        {data?.items.length === 0 && <p className="py-10 text-center text-ink-2">No reviews match.</p>}
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setF({ ...f, page })} />}
    </>
  );
}
