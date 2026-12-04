"use client";
import React, { useEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "./cn";

/** "2026-12-04" -> "04/12/2026". */
export const isoToDmy = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

/** "4/12/2026", "04-12-26", "04.12.2026" or "04122026" -> "2026-12-04"; null when it is not a real date. */
export function dmyToIso(text: string): string | null {
  const t = text.trim();
  const m = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{2}|\d{4})$/.exec(t) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(t);
  if (!m) return null;
  const [d, mo] = [Number(m[1]), Number(m[2])];
  const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

type Props = React.InputHTMLAttributes<HTMLInputElement>;

/**
 * A date field that always reads day/month/year. The browser's own date field follows the Windows region
 * (month/day/year on most pharmacy PCs). The value going in and out stays the ISO date (2026-12-04), and
 * onChange gets an event whose target.value is that date, so it drops in for <input type="date">.
 */
export const DateInput = React.forwardRef<HTMLInputElement, Props>(function DateInput({ value, onChange, min, max, disabled, className, type: _type, ...rest }, ref) {
  const iso = typeof value === "string" ? value : "";
  const [text, setText] = useState(isoToDmy(iso));
  const picker = useRef<HTMLInputElement>(null);
  // a new value from outside (a preset, a reset) replaces what is shown, unless the text already means it
  useEffect(() => setText((t) => (dmyToIso(t) === iso || (!iso && !t.trim()) ? t : isoToDmy(iso))), [iso]);
  const emit = (next: string) => onChange?.({ target: { value: next }, currentTarget: { value: next } } as unknown as React.ChangeEvent<HTMLInputElement>);
  const bad = text.trim() !== "" && dmyToIso(text) === null;
  return (
    <div className="relative">
      <input ref={ref} {...rest} type="text" inputMode="numeric" autoComplete="off" placeholder="dd/mm/yyyy" disabled={disabled} value={text}
        aria-invalid={rest["aria-invalid"] ?? (bad || undefined)}
        className={cn("input pr-9", bad && "border-danger", className)}
        onChange={(e) => {
          setText(e.target.value);
          const next = e.target.value.trim() === "" ? "" : dmyToIso(e.target.value);
          if (next !== null && next !== iso) emit(next);
        }}
        onBlur={(e) => { const next = dmyToIso(text); if (next) setText(isoToDmy(next)); rest.onBlur?.(e); }} />
      <button type="button" tabIndex={-1} disabled={disabled} aria-label="Choose a date" title="Choose a date"
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-fg-muted hover:text-fg disabled:opacity-50"
        onClick={() => { try { picker.current?.showPicker(); } catch { picker.current?.focus(); } }}>
        <CalendarDays className="h-4 w-4" aria-hidden />
      </button>
      <input ref={picker} type="date" tabIndex={-1} aria-hidden className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0" value={iso} min={min} max={max}
        onChange={(e) => { setText(isoToDmy(e.target.value)); emit(e.target.value); }} />
    </div>
  );
});
