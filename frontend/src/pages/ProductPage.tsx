import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Heart, PackageX, Ruler, ShoppingCart } from 'lucide-react';
import { api } from '../lib/api';
import type { ProductDetail } from '../lib/types';
import { Price, ProductGrid, ProductImage, QtyStepper, Stars, StockPill } from '../components/ProductBits';
import SizeChart from '../components/SizeChart';
import ReviewsSection from '../components/ReviewsSection';
import { Empty, Spinner } from '../components/ui';
import { useShop } from '../context/Shop';

export default function ProductPage() {
  const { id } = useParams();
  const [p, setP] = useState<ProductDetail | null>(null);
  const [error, setError] = useState('');
  const [size, setSize] = useState('');
  const [sizeError, setSizeError] = useState(false);
  const [chart, setChart] = useState(false);
  const { qtyOf, setQty, isWished, toggleWish, setDrawerOpen } = useShop();

  useEffect(() => {
    setP(null);
    setError('');
    setSize('');
    setSizeError(false);
    api<ProductDetail>(`/products/${id}`).then(setP).catch((e) => setError(e.message));
    window.scrollTo(0, 0);
  }, [id]);

  if (error) return <div className="mx-auto max-w-xl px-5 pt-10"><Empty icon={<PackageX size={30} />} title="Product not found" text={error} action={<Link to="/" className="btn">Back to the store</Link>} /></div>;
  if (!p) return <Spinner />;

  const wished = isWished(p.id);
  const q = qtyOf(p.id, size);
  const add = () => {
    if (p.sizes.length && !size) return setSizeError(true); // clothes need a size first
    setQty(p, 1, size);
  };
  const availability = p.stockStatus === 'out_of_stock' ? 'Out of stock' : p.stockStatus === 'low_stock' ? `Only ${p.stock} left` : 'In stock';

  return (
    <div className="mx-auto max-w-7xl px-5">
      <nav className="flex flex-wrap gap-2 pb-1.5 pt-5 text-[13.5px] text-ink-2">
        <Link to="/" className="font-semibold text-noir">Home</Link> /
        {p.category && <><Link to={`/c/${p.category.id}`} className="font-semibold text-noir">{p.category.name}</Link> /</>}
        <Link to={`/c/${p.category?.id}?sub=${p.subcategory.id}`} className="font-semibold text-noir">{p.subcategory.name}</Link> / <span>{p.name}</span>
      </nav>
      <div className="grid gap-10 py-3 md:grid-cols-2">
        <div className="aspect-[1/0.9] rounded-2xl border border-line bg-white p-7 text-[clamp(100px,18vw,190px)]"><ProductImage p={p} /></div>
        <div>
          <span className="text-[13px] font-bold uppercase tracking-[0.08em] text-cherry">{p.brand}</span>
          <h1 className="display mt-1.5 text-[clamp(30px,4vw,46px)] leading-[1.05]">{p.name}</h1>
          <p className="mt-1.5 text-ink-2">{p.subcategory.name}, {p.unit}</p>
          {p.rating.count > 0 && <a href="#reviews" className="mt-2 flex items-center gap-1.5 text-sm text-ink-2 hover:text-noir"><Stars value={p.rating.average} /> {p.rating.average.toFixed(1)} ({p.rating.count} review{p.rating.count === 1 ? '' : 's'})</a>}
          <div className="mb-1 mt-3.5 flex items-center gap-3"><Price p={p} big />{p.discountPercent > 0 && <span className="pill bg-cherry text-cotton">{p.discountPercent}% off</span>}</div>
          {p.sizes.length > 0 && (
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between gap-3"><span className="label">Size{size && `: ${size}`}</span>
                <button className="flex items-center gap-1.5 text-sm font-semibold text-cherry underline" onClick={() => setChart(true)}><Ruler size={15} /> Size chart</button></div>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Choose a size">
                {p.sizes.map((s) => (
                  <button key={s} role="radio" aria-checked={size === s} onClick={() => { setSize(s); setSizeError(false); }}
                    className={`min-w-[52px] rounded-lg border-[1.5px] px-3 py-2 text-sm font-bold transition ${size === s ? 'border-cherry bg-cherry text-cotton' : 'border-line bg-card hover:border-noir'}`}>{s}</button>
                ))}
              </div>
              {sizeError && <p className="mt-1.5 text-sm font-semibold text-cherry">Please choose a size.</p>}
            </div>
          )}
          <div className="my-5 flex flex-wrap items-center gap-3">
            {p.stockStatus === 'out_of_stock' ? <button className="btn" disabled>Out of stock</button>
              : q ? <><QtyStepper product={p} size={18} itemSize={size} /><button className="btn" onClick={() => setDrawerOpen(true)}>View cart</button></>
              : <button className="btn" onClick={add}><ShoppingCart size={18} /> Add to cart</button>}
            <button className="btn-ghost" onClick={() => toggleWish(p)} aria-pressed={wished}><Heart size={18} fill={wished ? 'currentColor' : 'none'} /> {wished ? 'Saved' : 'Save'}</button>
          </div>
          <dl className="my-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-2">Availability</dt><dd className="flex items-center gap-2 font-semibold">{availability} <StockPill status={p.stockStatus} stock={p.stock} /></dd>
            <dt className="text-ink-2">Delivery</dt><dd className="font-semibold">Same day in Karachi if you order before 4 PM</dd>
            <dt className="text-ink-2">Item code</dt><dd className="font-semibold">{p.sku}</dd>
          </dl>
          <p className="max-w-[52ch] text-ink-2">{p.description}</p>
        </div>
      </div>
      <ReviewsSection productId={p.id} productName={p.name} />
      {chart && <SizeChart subcategory={p.subcategory.name} onClose={() => setChart(false)} />}
      {p.related.length > 0 && (
        <section className="pt-8"><h2 className="display squiggle mb-4 text-[clamp(24px,3vw,32px)]">More from {p.subcategory.name}</h2><ProductGrid items={p.related} /></section>
      )}
    </div>
  );
}
