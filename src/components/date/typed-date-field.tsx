'use client';

import { CalendarDays } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { dateToISO, isoToDate, todayIST } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { Calendar } from './calendar';

/** 'YYYY-MM-DD' → 'DD-MM-YYYY'. */
const isoToDmy = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;

/** The typed text → 'YYYY-MM-DD' when it is a complete, real DD-MM-YYYY date; otherwise null. */
export function dmyToIso(raw: string): string | null {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(raw.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? `${y}-${m[2]}-${m[1]}` : null;
}

/** Digits only, with the dashes added as you type: 16022025 → 16-02-2025. */
function maskDmy(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8);
  return d.slice(0, 2) + (d.length > 2 ? `-${d.slice(2, 4)}` : '') + (d.length > 4 ? `-${d.slice(4, 8)}` : '');
}

/**
 * A date you can type (DD-MM-YYYY, dashes added for you) or pick from a roomy calendar. Both stay in step:
 * a typed date moves the calendar to that day, and picking a day fills the box. The value is the text itself, so the
 * caller decides how to validate it.
 */
export function TypedDateField({
  value,
  onChange,
  placeholder = 'DD-MM-YYYY',
  invalid,
  className,
}: {
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  invalid?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const iso = dmyToIso(value);
  const [month, setMonth] = useState<Date>(() => isoToDate(iso ?? todayIST()));
  // A typed date moves the calendar to its month.
  useEffect(() => {
    if (iso) setMonth(isoToDate(iso));
  }, [iso]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div ref={anchorRef} className={cn('relative', className)}>
          <input
            inputMode="numeric"
            maxLength={10}
            autoComplete="off"
            placeholder={placeholder}
            value={value}
            aria-invalid={invalid || undefined}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
            onChange={(e) => onChange(maskDmy(e.target.value))}
            className={cn(
              'min-h-10 w-full rounded-lg border bg-white py-2 pr-10 pl-[10px] text-[13px] text-[#263f58] outline-none placeholder:text-[#9db0c3] focus:border-[#347ce2] focus:ring-4 focus:ring-[#347ce2]/12',
              value && !iso && value.length === 10 ? 'border-[#b42318]' : 'border-[#d4dfeb]',
            )}
          />
          <button
            type="button"
            aria-label="Open calendar"
            tabIndex={-1}
            onClick={() => setOpen((o) => !o)}
            className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-[#2459bd] hover:bg-[#eff5fc]"
          >
            <CalendarDays className="size-[18px]" />
          </button>
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-auto p-3"
        // Keep the cursor in the box so typing carries on, and don't treat a click on the box itself as "outside".
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (anchorRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
      >
        <Calendar
          large
          mode="single"
          month={month}
          onMonthChange={setMonth}
          selected={iso ? isoToDate(iso) : undefined}
          onSelect={(d) => {
            if (!d) return;
            onChange(isoToDmy(dateToISO(d)));
            setOpen(false);
          }}
        />
        <div className="border-line mt-2 flex items-center justify-between border-t pt-2">
          <button
            type="button"
            className="cursor-pointer rounded-lg px-3 py-1.5 text-[13px] font-semibold text-[#b42318] hover:bg-[#fff0ef]"
            onClick={() => { onChange(''); setOpen(false); }}
          >
            Clear
          </button>
          <button
            type="button"
            className="cursor-pointer rounded-lg bg-[#eff5fc] px-3 py-1.5 text-[13px] font-semibold text-[#2459bd] hover:bg-[#e1edfb]"
            onClick={() => { onChange(isoToDmy(todayIST())); setOpen(false); }}
          >
            Today
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
