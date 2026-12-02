import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Promotion } from '../lib/types';
import { useToast } from '../context/Toast';

const SEEN = 'rb_promo_seen';

/** the running promotion, shown once per visit and easy to close (REQ-PROMO) */
export default function PromoPopup() {
  const toast = useToast();
  const [p, setP] = useState<Promotion | null>(null);
  useEffect(() => {
    const t = setTimeout(() => api<{ popup: Promotion | null }>('/promotions/active').then(({ popup }) => {
      if (popup && sessionStorage.getItem(SEEN) !== String(popup.id)) setP(popup);
    }).catch(() => {}), 1200);
    return () => clearTimeout(t);
  }, []);
  if (!p) return null;
  const close = () => { sessionStorage.setItem(SEEN, String(p.id)); setP(null); };
  const ends = new Date(p.endsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-noir/55 p-4" role="dialog" aria-modal="true" aria-label={p.popupTitle || p.name} onClick={close}>
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-cotton text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <button className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-noir hover:bg-white" onClick={close} aria-label="Close"><X size={18} /></button>
        <div className="bg-cherry px-6 pb-7 pt-8 text-cotton">
          <span className="text-[13px] font-bold uppercase tracking-[0.12em] text-cotton/80">Limited time offer</span>
          <div className="display mt-1 text-[64px] leading-none">{p.discountPercent}% off</div>
          <h2 className="display mt-2 text-2xl">{p.popupTitle || p.name}</h2>
        </div>
        <div className="px-6 pb-6 pt-5">
          {p.popupText && <p className="text-ink-2">{p.popupText}</p>}
          {p.product?.imageUrl && <img src={p.product.imageUrl} alt="" className="mx-auto mt-3 h-24 object-contain" />}
          {p.code && (
            <button className="mx-auto mt-4 flex items-center gap-2 rounded-lg border-2 border-dashed border-cherry px-4 py-2 font-bold tracking-widest text-cherry"
              onClick={() => { navigator.clipboard?.writeText(p.code!); toast('Code copied. Use it at checkout.'); }}>
              {p.code} <Copy size={16} />
            </button>
          )}
          {p.code && p.minOrder > 0 && <p className="mt-2 text-xs text-ink-3">On orders of Rs. {Number(p.minOrder).toLocaleString('en-US')} or more</p>}
          <p className="mt-2 text-xs text-ink-3">Ends {ends}</p>
          <div className="mt-5 flex justify-center gap-2.5">
            <Link to={p.link} className="btn px-6" onClick={close}>Shop now</Link>
            <button className="btn-ghost" onClick={close}>Maybe later</button>
          </div>
        </div>
      </div>
    </div>
  );
}
