import { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { api } from '../lib/api';
import { dateTime } from '../lib/format';
import type { Reviews } from '../lib/types';
import { useAuth } from '../context/Auth';
import { useToast } from '../context/Toast';
import { Modal } from './ui';
import { Stars } from './ProductBits';
import Dropdown from './Dropdown';

type Eligible = { orderNumber: string; review: { rating: number; comment: string } | null }[];

/** ratings summary, latest reviews and the "Write a review" form for buyers (REQ-FB-1 to REQ-FB-4) */
export default function ReviewsSection({ productId, productName }: { productId: number; productName: string }) {
  const { customer } = useAuth();
  const [data, setData] = useState<Reviews | null>(null);
  const [eligible, setEligible] = useState<Eligible>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api<Reviews>(`/products/${productId}/reviews`).then(setData).catch(() => setData(null));
  }, [productId]);
  useEffect(() => {
    if (customer) api<Eligible>(`/reviews/eligible?productId=${productId}`).then(setEligible).catch(() => setEligible([]));
    else setEligible([]);
  }, [productId, customer]);

  if (!data) return null;
  const already = eligible.find((e) => e.review);
  return (
    <section id="reviews" className="scroll-mt-44 pt-10">
      <h2 className="display squiggle mb-4 text-[clamp(24px,3vw,32px)]">Ratings and reviews</h2>
      <div className="grid gap-6 md:grid-cols-[280px_1fr]">
        <div className="panel">
          <div className="flex items-end gap-2"><b className="display text-5xl">{data.count ? data.average.toFixed(1) : '–'}</b><span className="pb-1.5 text-ink-2">out of 5</span></div>
          <Stars value={data.average} size={18} className="mt-1" />
          <p className="mt-1 text-sm text-ink-2">{data.count} review{data.count === 1 ? '' : 's'}</p>
          <div className="mt-4 space-y-1.5">
            {data.stars.map((s) => (
              <div key={s.stars} className="grid grid-cols-[34px_1fr_24px] items-center gap-2 text-xs">
                <span>{s.stars} star</span>
                <span className="h-2 overflow-hidden rounded-full bg-tint"><span className="block h-full rounded-full bg-[#D99A1E]" style={{ width: `${data.count ? (s.count / data.count) * 100 : 0}%` }} /></span>
                <span className="text-right text-ink-2">{s.count}</span>
              </div>
            ))}
          </div>
          {eligible.length > 0
            ? <button className="btn mt-5 w-full" onClick={() => setOpen(true)}>{already ? 'Edit your review' : 'Write a review'}</button>
            : <p className="mt-5 text-xs text-ink-3">Only customers who received this product can review it.</p>}
        </div>
        <div className="flex flex-col gap-3">
          {data.items.length === 0 && <div className="panel flex items-center gap-3 text-ink-2"><MessageSquare size={20} /> No reviews yet. Be the first to share what you think.</div>}
          {data.items.map((r) => (
            <article key={r.id} className="panel py-4">
              <div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} /><b className="text-sm">{r.author}</b><span className="text-xs text-ink-3">{dateTime(r.date)}</span></div>
              {r.comment && <p className="mt-1.5 text-[15px]">{r.comment}</p>}
            </article>
          ))}
        </div>
      </div>
      {open && <ReviewForm productId={productId} productName={productName} eligible={eligible} onClose={() => setOpen(false)}
        onSaved={(d) => { setData(d); setOpen(false); api<Eligible>(`/reviews/eligible?productId=${productId}`).then(setEligible); }} />}
    </section>
  );
}

export function ReviewForm({ productId, productName, eligible, onClose, onSaved }:
  { productId: number; productName: string; eligible: Eligible; onClose: () => void; onSaved: (d: Reviews) => void }) {
  const toast = useToast();
  const [orderNumber, setOrderNumber] = useState(eligible[0]?.orderNumber || '');
  const old = eligible.find((e) => e.orderNumber === orderNumber)?.review;
  const [rating, setRating] = useState(old?.rating || 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(old?.comment || '');
  const [error, setError] = useState('');

  useEffect(() => { setRating(old?.rating || 0); setComment(old?.comment || ''); }, [orderNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!rating) return setError('Please choose a star rating.');
    try {
      onSaved(await api<Reviews>('/reviews', { method: 'POST', body: { productId, orderNumber, rating, comment } }));
      toast(old ? 'Your review was updated' : 'Thank you for your review');
    } catch (e) {
      setError((e as Error).message || 'Your review could not be saved. Please try again.');
    }
  };

  return (
    <Modal title={old ? 'Edit your review' : 'Write a review'} onClose={onClose}>
      <p className="mb-3 text-ink-2">{productName}</p>
      {eligible.length > 1 && <Dropdown className="mb-3" label="For order" value={orderNumber} onChange={setOrderNumber}
        options={eligible.map((e) => ({ value: e.orderNumber, label: e.orderNumber, hint: e.review ? 'Already reviewed, you can edit it' : undefined }))} />}
      <span className="label">Your rating</span>
      <div className="mb-3 mt-1 flex gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" onMouseEnter={() => setHover(i)} onClick={() => { setRating(i); setError(''); }} aria-label={`${i} star${i > 1 ? 's' : ''}`}
            className={`text-3xl leading-none transition hover:scale-110 ${(hover || rating) >= i ? 'text-[#D99A1E]' : 'text-line'}`}>★</button>
        ))}
      </div>
      <label className="flex flex-col gap-1.5"><span className="label">Your review (optional)</span>
        <textarea className="input min-h-[110px]" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What did you like or not like about it?" />
        <span className="self-end text-xs text-ink-3">{comment.length}/500</span></label>
      {error && <p className="mt-1 text-sm font-semibold text-cherry">{error}</p>}
      <div className="mt-4 flex gap-2.5"><button className="btn" onClick={save}>Submit</button><button className="btn-ghost" onClick={onClose}>Cancel</button></div>
    </Modal>
  );
}
