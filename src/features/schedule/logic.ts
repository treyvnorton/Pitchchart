/**
 * Pure schedule and record logic. No store access here, so it is easy to test
 * and to reuse from the stats screens.
 */
import { formatMonth, todayISO } from '@/features/common/format';

export interface GameLike {
  id: string;
  date: string;
  status: string; // 'scheduled' | 'in_progress' | 'final' (others are tolerated)
  time?: string;
  opponentId: string;
  seasonId?: string;
  /** 'scrimmage' games never count toward the record. */
  gameType?: string;
}

/** Sort key "YYYY-MM-DD HH:MM" (games with no time sort first that day). */
export function gameKey(g: { date: string; time?: string }): string {
  return `${g.date.slice(0, 10)} ${g.time ?? '00:00'}`;
}

export interface Score {
  us: number;
  them: number;
}

export type Outcome = 'W' | 'L' | 'T';

export function outcome(score: Score | undefined): Outcome | undefined {
  if (!score) return undefined;
  if (score.us > score.them) return 'W';
  if (score.us < score.them) return 'L';
  return 'T';
}

export interface Record {
  w: number;
  l: number;
  t: number;
  runsFor: number;
  runsAgainst: number;
  played: number;
}

export function emptyRecord(): Record {
  return { w: 0, l: 0, t: 0, runsFor: 0, runsAgainst: 0, played: 0 };
}

/** W-L(-T) record from final games only (scrimmages left out). */
export function computeRecord<G extends GameLike>(
  games: G[],
  scoreOf: (g: G) => Score | undefined,
): Record {
  const r = emptyRecord();
  for (const g of games) {
    if (g.status !== 'final' || g.gameType === 'scrimmage') continue;
    const s = scoreOf(g);
    const o = outcome(s);
    if (!s || !o) continue;
    r.played++;
    r.runsFor += s.us;
    r.runsAgainst += s.them;
    if (o === 'W') r.w++;
    else if (o === 'L') r.l++;
    else r.t++;
  }
  return r;
}

/** "12-4" or "12-4-1" */
export function formatRecord(r: Record): string {
  return r.t ? `${r.w}-${r.l}-${r.t}` : `${r.w}-${r.l}`;
}

/** Current streak from final games, newest first: "W3", "L1", or "". */
export function streak<G extends GameLike>(games: G[], scoreOf: (g: G) => Score | undefined): string {
  const finals = sortGames(games.filter((g) => g.status === 'final' && g.gameType !== 'scrimmage'), 'desc');
  let kind: Outcome | undefined;
  let n = 0;
  for (const g of finals) {
    const o = outcome(scoreOf(g));
    if (!o) continue;
    if (!kind) kind = o;
    if (o !== kind) break;
    n++;
  }
  return kind ? `${kind}${n}` : '';
}

export function sortGames<G extends GameLike>(games: G[], dir: 'asc' | 'desc' = 'asc'): G[] {
  const k = dir === 'asc' ? 1 : -1;
  return [...games].sort((a, b) => k * gameKey(a).localeCompare(gameKey(b)));
}

export interface ScheduleSections<G> {
  live: G[];
  upcoming: G[];
  /** Scheduled games whose date has passed but were never charted. */
  needsResult: G[];
  results: G[];
}

/**
 * Split games the way a coach scans a schedule: games in progress first,
 * then what is next, then results newest first.
 */
export function splitSchedule<G extends GameLike>(games: G[], today = todayISO()): ScheduleSections<G> {
  const live: G[] = [];
  const upcoming: G[] = [];
  const needsResult: G[] = [];
  const results: G[] = [];
  for (const g of games) {
    if (g.status === 'in_progress') live.push(g);
    else if (g.status === 'final') results.push(g);
    else if (g.date.slice(0, 10) < today) needsResult.push(g);
    else upcoming.push(g);
  }
  return {
    live: sortGames(live),
    upcoming: sortGames(upcoming),
    needsResult: sortGames(needsResult, 'desc'),
    results: sortGames(results, 'desc'),
  };
}

/** Group games by month for the full-schedule list. */
export function groupByMonth<G extends GameLike>(games: G[]): { title: string; data: G[] }[] {
  const out: { title: string; data: G[] }[] = [];
  for (const g of sortGames(games)) {
    const title = formatMonth(g.date);
    const last = out[out.length - 1];
    if (last && last.title === title) last.data.push(g);
    else out.push({ title, data: [g] });
  }
  return out;
}

/** "vs" for home, "@" for away, as on most schedules. */
export function vsAt(homeAway: string): string {
  return homeAway === 'away' ? '@' : 'vs';
}

/** How a game reads in a list: "vs Tigers", "@ Tigers", or "Scrimmage". */
export function matchupTitle(g: { homeAway: string; gameType?: string }, opponentName?: string): string {
  if (g.gameType === 'scrimmage') return 'Scrimmage';
  return `${vsAt(g.homeAway)} ${opponentName ?? 'Opponent'}`;
}

/** Which season a date falls in, or the latest season that has started. */
export function seasonForDate<S extends { id: string; startDate?: string; endDate?: string }>(
  seasons: S[],
  date: string,
): S | undefined {
  const d = date.slice(0, 10);
  const inside = seasons.find((s) => (!s.startDate || s.startDate <= d) && (!s.endDate || d <= s.endDate));
  if (inside) return inside;
  const started = [...seasons]
    .filter((s) => !!s.startDate && s.startDate <= d)
    .sort((a, b) => (a.startDate! < b.startDate! ? 1 : -1));
  return started[0];
}
