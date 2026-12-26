'use client';

import type { ReactNode } from 'react';
import { inputClass } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const BLOCK_CELL = '[&>tr>td]:border-y [&>tr>td]:border-[#c9dce6] [&>tr>td]:bg-[#f1f5f8] [&>tr>td]:px-3 [&>tr>td]:py-3 [&>tr>td]:align-middle [&>tr>td]:font-semibold [&>tr>td]:text-[#17465a] '
  + '[&>tr>td:first-child]:rounded-l-[14px] [&>tr>td:first-child]:border-l [&>tr>td:last-child]:rounded-r-[14px] [&>tr>td:last-child]:border-r';
const BLOCK_HEAD = '[&_th]:border-y [&_th]:border-[#c6d9e5] [&_th]:bg-[#dfeaf2] [&_th:first-child]:rounded-l-[10px] [&_th:first-child]:border-l [&_th:last-child]:rounded-r-[10px] [&_th:last-child]:border-r';

export function Table({ head, children, empty, minWidth = 760, blocks }: {
  head: string[]; children: ReactNode[]; empty: string; minWidth?: number;
  /** Record blocks instead of a ruled table, for the breakdown lists. */
  blocks?: boolean;
}) {
  if (children.length === 0) return <p className="border-line text-ink-500 rounded-xl border border-dashed p-4 text-[13px]">{empty}</p>;
  if (blocks) {
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-x-0 border-spacing-y-2 text-left text-[13px]" style={{ minWidth }}>
          <thead className={cn('text-[11px] font-bold text-[#24536c]', BLOCK_HEAD)}>
            <tr>{head.map((h, i) => <th key={i} className="px-3 py-2.5 whitespace-nowrap">{h}</th>)}</tr>
          </thead>
          <tbody className={BLOCK_CELL}>{children}</tbody>
        </table>
      </div>
    );
  }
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

/** `blue`: solid blue (Preventive Maintenance); otherwise the white chip with blue text. */
export function Small({ onClick, children, type = 'button', disabled, blue }: { onClick?: () => void; children: ReactNode; type?: 'button' | 'submit'; disabled?: boolean; blue?: boolean }) {
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      className={blue
        ? 'bg-primary-btn cursor-pointer rounded-[9px] border border-transparent px-2.5 py-1.5 text-[12px] font-bold whitespace-nowrap text-white hover:brightness-[1.06] disabled:opacity-50'
        : 'hover:border-brand-300 border-line bg-surface cursor-pointer rounded-[9px] border px-2.5 py-1.5 text-[12px] font-bold whitespace-nowrap text-[#2459bd] disabled:opacity-50'}>
      {children}
    </button>
  );
}

const TONES = {
  plain: ['border-line bg-canvas/40', 'text-ink-900'],
  blue: ['border-[#c5dbee] bg-[#edf5fc]', 'text-[#245cff]'],
  teal: ['border-[#b8d8dc] bg-[#edf7f6]', 'text-[#08727a]'],
} as const;

export function Section({ title, hint, children, tone = 'plain' }: { title: string; hint?: string; children: ReactNode; tone?: keyof typeof TONES }) {
  const [box, heading] = TONES[tone];
  return (
    <section className={cn('rounded-2xl border p-4', box)}>
      <h3 className={cn('text-[15px] font-bold', heading)}>{title}</h3>
      {hint && <p className="text-ink-500 mb-3 text-xs">{hint}</p>}
      {children}
    </section>
  );
}

/** Which plant and incident a popup is about. */
export function Tag({ children, quiet }: { children: ReactNode; quiet?: boolean }) {
  return (
    <span className={cn('inline-flex rounded-full border px-3 py-1 text-[13px] font-bold',
      quiet ? 'border-[#c8dce9] bg-[#e9f2f8] text-[#254d66]' : 'border-[#b9ded8] bg-[#e3f2f0] text-[#086e70]')}>
      {children}
    </span>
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
