import { format, isValid, parseISO, differenceInCalendarDays } from 'date-fns';

export function formatINR(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? roundCurrency(amount) : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return `${safe < 0 ? '-' : ''}${symbol}${formatted}`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatDate(
  isoDate: string | undefined | null,
  pattern: string = 'dd MMM yyyy',
): string {
  if (!isoDate) return '—';
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) return isoDate;
  return format(parsed, pattern);
}

export function formatDateTime(isoDateTime: string | undefined | null): string {
  if (!isoDateTime) return '—';
  const parsed = parseISO(isoDateTime);
  if (!isValid(parsed)) return isoDateTime;
  return format(parsed, 'dd MMM yyyy, hh:mm a');
}

export function calcInclusiveDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 0;
  const s = parseISO(startDate);
  const e = parseISO(endDate);
  if (!isValid(s) || !isValid(e)) return 0;
  const diff = differenceInCalendarDays(e, s) + 1;
  return diff > 0 ? diff : 0;
}

export function normalizeDimensions(dim: string): string {
  return dim.toLowerCase().replace(/\s+/g, '').replace(/[×X*]/g, 'x');
}

export function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase().slice(-4);
  return `${prefix}-${ts}${rand}`;
}

export function nextRefCode(prefix: string, existingCodes: string[]): string {
  const regex = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`, 'i');
  let max = 0;
  for (const code of existingCodes) {
    const match = code.match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
