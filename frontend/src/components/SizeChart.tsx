import { Modal } from './ui';

// measurements in inches; Kids sizes in age groups
const CHARTS: Record<string, { head: string[]; rows: string[][]; note: string }> = {
  Men: {
    head: ['Size', 'Chest', 'Length', 'Shoulder'],
    rows: [['S', '36-38', '27', '17'], ['M', '38-40', '28', '18'], ['L', '40-42', '29', '19'], ['XL', '42-44', '30', '20']],
    note: 'Measure around the fullest part of your chest. If you are between two sizes, choose the bigger one.',
  },
  Women: {
    head: ['Size', 'Bust', 'Waist', 'Length'],
    rows: [['XS', '32', '26', '40'], ['S', '34', '28', '41'], ['M', '36', '30', '42'], ['L', '38', '32', '43'], ['XL', '40', '34', '44']],
    note: 'Kurta length is measured from the shoulder down. Lawn may shrink a little after the first wash.',
  },
  Kids: {
    head: ['Size', 'Height (cm)', 'Chest', 'Pant length'],
    rows: [['2-3Y', '92-98', '21', '17'], ['4-5Y', '104-110', '23', '20'], ['6-7Y', '116-122', '25', '23'], ['8-9Y', '128-134', '27', '26']],
    note: 'Ages are a guide only. Height is the best way to choose a kids size.',
  },
};

export const chartFor = (subcategory: string) => CHARTS[subcategory] ?? CHARTS.Men;

export default function SizeChart({ subcategory, onClose }: { subcategory: string; onClose: () => void }) {
  const c = chartFor(subcategory);
  return (
    <Modal title={`Size chart: ${subcategory}`} onClose={onClose}>
      <p className="mb-3 text-sm text-ink-2">All measurements are in inches{subcategory === 'Kids' ? ', except height' : ''}.</p>
      <div className="overflow-x-auto rounded-xl border-[1.5px] border-line">
        <table className="w-full text-sm">
          <thead><tr>{c.head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody>{c.rows.map((r) => <tr key={r[0]}>{r.map((v, i) => <td key={i} className={`td ${i === 0 ? 'font-bold' : ''}`}>{v}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-ink-2">{c.note}</p>
    </Modal>
  );
}
