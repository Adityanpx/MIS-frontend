'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker, type DayPickerProps } from 'react-day-picker';

/** react-day-picker v9 styled with the design tokens (no default stylesheet needed). */
export function Calendar({ large, ...props }: DayPickerProps & { large?: boolean }) {
  return (
    <DayPicker
      showOutsideDays
      captionLayout={large ? 'dropdown' : 'label'}
      startMonth={large ? new Date(2000, 0) : undefined}
      endMonth={large ? new Date(2050, 11) : undefined}
      weekStartsOn={1}
      classNames={{
        root: 'relative select-none',
        months: 'relative flex flex-col gap-6 sm:flex-row',
        month: large ? 'space-y-4' : 'space-y-3',
        month_caption: large ? 'flex h-11 items-center justify-center' : 'flex h-9 items-center justify-center',
        caption_label: large
          ? 'flex items-center gap-1 text-[15px] font-semibold text-ink-900 [&>svg]:size-4'
          : 'text-sm font-semibold text-ink-900',
        dropdowns: 'flex items-center justify-center gap-2',
        dropdown_root:
          'relative rounded-lg border border-line bg-canvas px-3 py-1.5 hover:border-ink-300 has-focus:border-brand-500 has-focus:ring-4 has-focus:ring-brand-500/12',
        dropdown: 'absolute inset-0 cursor-pointer opacity-0',
        nav: large
          ? 'absolute inset-x-0 top-0 z-10 flex h-11 items-center justify-between'
          : 'absolute inset-x-0 top-0 z-10 flex h-9 items-center justify-between',
        button_previous:
          'grid size-9 place-items-center rounded-full text-ink-700 transition-colors hover:bg-muted-bg disabled:opacity-30',
        button_next:
          'grid size-9 place-items-center rounded-full text-ink-700 transition-colors hover:bg-muted-bg disabled:opacity-30',
        month_grid: 'w-full border-collapse',
        weekdays: '',
        weekday: large
          ? 'h-10 w-12 text-xs font-semibold uppercase tracking-wide text-ink-400'
          : 'h-8 w-9 text-[11px] font-medium uppercase tracking-wide text-ink-400',
        week: '',
        day: large ? 'p-0 text-center text-[15px]' : 'p-0 text-center text-sm',
        day_button: `mx-auto my-0.5 grid ${large ? 'size-12' : 'size-9'} place-items-center rounded-full text-ink-700 tabular transition-colors hover:bg-muted-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500`,
        selected:
          '[&>button]:bg-brand-500 [&>button]:font-semibold [&>button]:text-white [&>button]:hover:bg-brand-600',
        range_start: 'rounded-l-full bg-brand-50',
        range_end: 'rounded-r-full bg-brand-50',
        range_middle: 'bg-brand-50 [&>button]:bg-transparent! [&>button]:font-medium! [&>button]:text-brand-600!',
        today: '[&>button]:font-bold [&>button]:text-brand-500',
        outside: 'opacity-40',
        disabled: 'pointer-events-none opacity-30',
        hidden: 'invisible',
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />,
      }}
      {...props}
    />
  );
}
