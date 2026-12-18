/**
 * Bullpen numbers: strike % and pitch mix by pitch type, for one session or
 * many, and each session over time for trends. Pure, like the other reports.
 */
import { PITCH_TYPE_CODES } from '@/data/pitchTypes';
import type { Bullpen, BullpenPitch, PitchTypeCode } from '@/data/types';

export interface BullpenTypeLine {
  type: PitchTypeCode;
  pitches: number;
  strikes: number;
  /** Share of all pitches thrown, 0..1. */
  mixPct: number | null;
  strikePct: number | null;
}

export interface BullpenSummary {
  pitches: number;
  strikes: number;
  balls: number;
  strikePct: number | null;
  /** Only the pitch types thrown, in the standard pitch type order. */
  byType: BullpenTypeLine[];
}

const pct = (n: number, d: number) => (d > 0 ? n / d : null);

export function bullpenSummary(pitches: BullpenPitch[]): BullpenSummary {
  const total = pitches.length;
  const strikes = pitches.filter((p) => p.strike).length;
  const byType = PITCH_TYPE_CODES.map((type) => {
    const of = pitches.filter((p) => p.type === type);
    const k = of.filter((p) => p.strike).length;
    return { type, pitches: of.length, strikes: k, mixPct: pct(of.length, total), strikePct: pct(k, of.length) };
  }).filter((r) => r.pitches > 0);
  return { pitches: total, strikes, balls: total - strikes, strikePct: pct(strikes, total), byType };
}

export interface BullpenSessionLine {
  bullpen: Bullpen;
  summary: BullpenSummary;
}

/** Each session's numbers, oldest first (for trends). */
export function bullpenTrend(bullpens: Bullpen[], pitches: BullpenPitch[]): BullpenSessionLine[] {
  const byPen = new Map<string, BullpenPitch[]>();
  for (const p of pitches) {
    const list = byPen.get(p.bullpenId);
    if (list) list.push(p);
    else byPen.set(p.bullpenId, [p]);
  }
  return [...bullpens]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((bullpen) => ({ bullpen, summary: bullpenSummary(byPen.get(bullpen.id) ?? []) }));
}

/** "67%" or "–". */
export function fmtPct(v: number | null): string {
  return v == null ? '–' : `${Math.round(v * 100)}%`;
}

export interface BullpenPitcherLine {
  pitcherId: string;
  sessions: number;
  lastDate: string;
  summary: BullpenSummary;
}

/** One line per pitcher, most pitches first. */
export function bullpenByPitcher(bullpens: Bullpen[], pitches: BullpenPitch[]): BullpenPitcherLine[] {
  const ids = [...new Set(bullpens.map((b) => b.pitcherId))];
  return ids
    .map((pitcherId) => {
      const mine = bullpens.filter((b) => b.pitcherId === pitcherId);
      const penIds = new Set(mine.map((b) => b.id));
      return {
        pitcherId,
        sessions: mine.length,
        lastDate: mine.map((b) => b.date).sort().pop() ?? '',
        summary: bullpenSummary(pitches.filter((p) => penIds.has(p.bullpenId))),
      };
    })
    .sort((a, b) => b.summary.pitches - a.summary.pitches);
}

/** Pitches that belong to the given sessions. */
export function pitchesForBullpens(bullpens: Bullpen[], pitches: BullpenPitch[]): BullpenPitch[] {
  const ids = new Set(bullpens.map((b) => b.id));
  return pitches.filter((p) => ids.has(p.bullpenId));
}
