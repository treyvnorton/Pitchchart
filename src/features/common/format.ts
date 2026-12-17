/** Formatting helpers shared by team, roster and schedule screens. */

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Parse "YYYY-MM-DD" or an ISO date-time into a local Date. */
export function parseDate(s: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
  if (!m) return new Date(s);
  return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
}

/** "Sat, Mar 14" */
export function formatDay(s: string): string {
  const d = parseDate(s);
  if (isNaN(d.getTime())) return s;
  return `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`;
}

/** "Mar 14, 2027" */
export function formatLongDate(s: string): string {
  const d = parseDate(s);
  if (isNaN(d.getTime())) return s;
  return `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** "4:30 PM", or '' when the value has no time part. */
export function formatTime(s: string): string {
  if (!/[T ]\d{2}:\d{2}/.test(s)) return '';
  const d = parseDate(s);
  const h = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "March 2027" for month section headers. */
export function formatMonth(s: string): string {
  const d = parseDate(s);
  const full = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return `${full[d.getMonth()]} ${d.getFullYear()}`;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** True for a valid "YYYY-MM-DD". */
export function isISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseDate(s);
  return !isNaN(d.getTime()) && d.getMonth() + 1 === +s.slice(5, 7);
}

/** True for a valid "HH:MM" 24h time, or empty. */
export function isTime(s: string): boolean {
  if (!s) return true;
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  return !!m && +m[1] < 24 && +m[2] < 60;
}

/** Accepts "4:30 PM", "4:30pm", "16:30" and returns "16:30", or null. */
export function normalizeTime(s: string): string | null {
  const t = s.trim().toLowerCase();
  if (!t) return '';
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/.exec(t);
  if (!m) return null;
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  const ap = m[3];
  if (ap) {
    if (h < 1 || h > 12) return null;
    if (ap.startsWith('p') && h !== 12) h += 12;
    if (ap.startsWith('a') && h === 12) h = 0;
  }
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** "R/R", "L/L", "S/R"; "?" for unknown. */
export function batsThrows(p: { bats?: string; throws?: string }): string {
  return `${p.bats ?? '?'}/${p.throws ?? '?'}`;
}

/** Sort jersey numbers numerically, with "00" before "0" as most teams print them, blanks last. */
export function compareJersey(a: string | undefined, b: string | undefined): number {
  const na = a && a.length ? a : null;
  const nb = b && b.length ? b : null;
  if (na === null && nb === null) return 0;
  if (na === null) return 1;
  if (nb === null) return -1;
  const ia = parseInt(na, 10);
  const ib = parseInt(nb, 10);
  if (isNaN(ia) || isNaN(ib)) return na.localeCompare(nb);
  if (ia !== ib) return ia - ib;
  return nb.length - na.length;
}

import type { Position } from '@/data/types';

export const POSITIONS: Position[] = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'EH', 'UT'];
