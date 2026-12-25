'use client';

import type { ReactNode } from 'react';
import { inputClass } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export function Table({ head, children, empty, minWidth = 760 }: { head: string[]; children: ReactNode[]; empty: string; minWidth?: number }) {
  if (children.length === 0) return <p className="border-line text-ink-500 rounded-xl border border-dashed p-4 text-[13px]">{empty}</p>;
  return (
    <div className="border-line overflow-x-auto rounded-xl border">
      <table className="w-full text-left text-[13px]" style={{ minWidth }}>
        <thead className="bg-canvas text-ink-600 text-[11px] font-bold">
          <tr>{head.map((h, i) => <th key={i} className="px-3 py-2.5 whitespace-nowrap">{h}</th>)}</tr>
        </thead>
        <tbody className="[&_td]:border-line [&_td]:border-t [&_td]:px-3 [&_td]:py-2 [&_td]:align-middle">{children}</tbody>
      </table>
    </div>
  );
}

const PILLS = {
  red: 'bg-[#fff0ef] text-[#b42318]', amber: 'bg-[#fff6e5] text-[#9a6100]', green: 'bg-[#e8f7f1] text-[#087f60]',
  blue: 'bg-[#eff6ff] text-[#2459bd]', grey: 'bg-[#f1f4f7] text-[#526579]',
} as const;
export function Pill({ tone, children }: { tone: keyof typeof PILLS; children: ReactNode }) {
  return <span className={cn('inline-flex rounded-full px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap', PILLS[tone])}>{children}</span>;
}

export function Small({ onClick, children, type = 'button', disabled }: { onClick?: () => void; children: ReactNode; type?: 'button' | 'submit'; disabled?: boolean }) {
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      className="hover:border-brand-300 border-line bg-surface cursor-pointer rounded-[9px] border px-2.5 py-1.5 text-[12px] font-bold whitespace-nowrap text-[#2459bd] disabled:opacity-50">
      {children}
    </button>
  );
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="border-line bg-canvas/40 rounded-2xl border p-4">
      <h3 className="text-ink-900 text-[15px] font-bold">{title}</h3>
      {hint && <p className="text-ink-500 mb-3 text-xs">{hint}</p>}
      {children}
    </section>
  );
}

export const formGrid = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3';
export const textareaClass = cn(inputClass, 'h-auto min-h-20 rounded-2xl py-3');

export function F({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={cn('text-ink-700 block min-w-0 text-[12px] font-bold', wide && 'sm:col-span-2 lg:col-span-3')}>
      {label}
      <span className="mt-1 block font-normal">{children}</span>
    </label>
  );
}

export function Choose({ value, onChange, options, placeholder, disabled, required }: {
  value: string; onChange: (v: string) => void; options: ReadonlyArray<{ value: string; label: string }>;
  placeholder?: string; disabled?: boolean; required?: boolean;
}) {
  return (
    <select className={inputClass} value={value} disabled={disabled} required={required} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
