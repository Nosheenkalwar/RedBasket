import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

/** a checkbox in the site style, used where the label holds more than plain text */
export function Tick({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: ReactNode }) {
  return (
    <label className="group flex cursor-pointer items-center gap-2.5 py-0.5 text-sm">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={`grid h-[18px] w-[18px] flex-none place-items-center rounded-[5px] border-[1.5px] transition peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cherry
        ${checked ? 'border-cherry bg-cherry text-cotton' : 'border-ink-3 bg-card group-hover:border-noir'}`}>
        {checked && <Check size={12} strokeWidth={3} />}
      </span>
      <span>{label}</span>
    </label>
  );
}
