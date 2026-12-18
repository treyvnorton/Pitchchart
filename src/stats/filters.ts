/**
 * The filter set available on every report (spec: Stats and reports > Filters).
 * Pitch-level rows are filtered on their own snapshot; plate-appearance rows are
 * filtered on the situation when the PA ended, except the count filter, which
 * keeps PAs that passed through any selected count ("results after reaching").
 */
import type { CountKey, DerivedData, PARow, PitchRow, RunnersKey } from './derive';
import type { PitchTypeCode as PitchType, Throws as Hand } from '@/data/types';

export type CountGroup = 'ahead' | 'behind' | 'even' | 'two_strikes' | 'three_balls' | 'first_pitch';

/** Groups are from the hitter's point of view, as hitting coaches say them. */
export const COUNT_GROUP_LABELS: Record<CountGroup, string> = {
  first_pitch: 'First pitch',
  ahead: 'Hitter ahead',
  even: 'Even',
  behind: 'Hitter behind',
  two_strikes: 'Two strikes',
  three_balls: 'Three balls',
};

export function countInGroup(count: CountKey, group: CountGroup): boolean {
  const [b, s] = count.split('-').map(Number);
  switch (group) {
    case 'first_pitch':
      return b === 0 && s === 0;
    case 'ahead':
      return b > s;
    case 'behind':
      return s > b;
    case 'even':
      return b === s;
    case 'two_strikes':
      return s === 2;
    case 'three_balls':
      return b === 3;
  }
}

export type RunnersFilter =
  | 'empty'
  | 'on1'
  | 'risp'
  | 'men_on'
  | 'loaded'
  | { exact: RunnersKey };

export function runnersMatch(key: RunnersKey, f: RunnersFilter): boolean {
  if (typeof f === 'object') return key === f.exact;
  switch (f) {
    case 'empty':
      return key === '---';
    case 'on1':
      return key === '1--';
    case 'risp':
      return key[1] === '2' || key[2] === '3';
    case 'men_on':
      return key !== '---';
    case 'loaded':
      return key === '123';
  }
}

export type ScoreFilter = 'ahead' | 'tied' | 'behind' | { diff: number };

/** Which kinds of games to count. Unset means games and scrimmages together. */
export type GameTypeFilter = 'game' | 'scrimmage';

export const GAME_TYPE_LABELS: Record<GameTypeFilter | 'all', string> = {
  all: 'Games + scrimmages',
  game: 'Games only',
  scrimmage: 'Scrimmages only',
};

export interface StatFilters {
  gameType?: GameTypeFilter;
  seasonIds?: string[]; // empty / undefined = all seasons (career)
  gameIds?: string[];
  dateFrom?: string;
  dateTo?: string;
  /** For our players: the opponent faced. For opponents: leave unset. */
  opponentTeamIds?: string[];
  counts?: CountKey[];
  countGroups?: CountGroup[];
  pitchTypes?: PitchType[];
  lineupSpots?: number[];
  runners?: RunnersFilter[];
  outs?: number[];
  /** Score from the batting side's point of view for hitters, pitching side for pitchers. */
  score?: ScoreFilter[];
  batterSides?: Hand[];
  pitcherHands?: Hand[];
  innings?: number[];
  timesThrough?: number[];
}

export const EMPTY_FILTERS: StatFilters = {};

function has<T>(list: T[] | undefined): list is T[] {
  return !!list && list.length > 0;
}

function scoreMatch(diff: number, f: ScoreFilter): boolean {
  if (typeof f === 'object') return diff === f.diff;
  if (f === 'ahead') return diff > 0;
  if (f === 'behind') return diff < 0;
  return diff === 0;
}

type Perspective = 'batting' | 'pitching';

function gameMatches(row: PitchRow | PARow, f: StatFilters, d: DerivedData, focusTeamId?: string) {
  const g = row.game;
  if (has(f.seasonIds) && !f.seasonIds.includes(g.seasonId ?? '')) return false;
  if (has(f.gameIds) && !f.gameIds.includes(g.id)) return false;
  if (f.gameType && (g.gameType ?? 'game') !== f.gameType) return false;
  if (f.dateFrom && g.date < f.dateFrom) return false;
  if (f.dateTo && g.date > f.dateTo) return false;
  if (has(f.opponentTeamIds)) {
    const team = focusTeamId ?? d.ourTeamId;
    if (!f.opponentTeamIds.includes(d.opponentOf(g.id, team))) return false;
  }
  return true;
}

function situationMatches(
  r: {
    outs: number;
    runners: RunnersKey;
    battingScoreDiff: number;
    batterSide: Hand;
    pitcherHand: Hand;
    timesThrough: number;
    pa: { spot: number; inning: number };
  },
  f: StatFilters,
  perspective: Perspective,
) {
  if (has(f.lineupSpots) && !f.lineupSpots.includes(r.pa.spot)) return false;
  if (has(f.innings) && !f.innings.includes(r.pa.inning)) return false;
  if (has(f.outs) && !f.outs.includes(r.outs)) return false;
  if (has(f.runners) && !f.runners.some((x) => runnersMatch(r.runners, x))) return false;
  if (has(f.score)) {
    const diff = perspective === 'batting' ? r.battingScoreDiff : -r.battingScoreDiff;
    if (!f.score.some((x) => scoreMatch(diff, x))) return false;
  }
  if (has(f.batterSides) && !f.batterSides.includes(r.batterSide)) return false;
  if (has(f.pitcherHands) && !f.pitcherHands.includes(r.pitcherHand)) return false;
  if (has(f.timesThrough) && !f.timesThrough.includes(r.timesThrough)) return false;
  return true;
}

function countMatches(count: CountKey, f: StatFilters) {
  if (has(f.counts) && !f.counts.includes(count)) return false;
  if (has(f.countGroups) && !f.countGroups.some((g) => countInGroup(count, g))) return false;
  return true;
}

export function filterPitches(
  rows: PitchRow[],
  f: StatFilters,
  d: DerivedData,
  perspective: Perspective,
  focusTeamId?: string,
): PitchRow[] {
  return rows.filter(
    (r) =>
      gameMatches(r, f, d, focusTeamId) &&
      situationMatches(r, f, perspective) &&
      countMatches(r.count, f) &&
      (!has(f.pitchTypes) || f.pitchTypes.includes(r.pitch.type)),
  );
}

export function filterPAs(
  rows: PARow[],
  f: StatFilters,
  d: DerivedData,
  perspective: Perspective,
  focusTeamId?: string,
): PARow[] {
  return rows.filter((r) => {
    if (!gameMatches(r, f, d, focusTeamId)) return false;
    if (!situationMatches(r, f, perspective)) return false;
    if (has(f.counts) || has(f.countGroups)) {
      let any = false;
      for (const c of r.countsReached) if (countMatches(c, f)) any = true;
      if (!any) return false;
    }
    if (has(f.pitchTypes)) {
      // A PA matches a pitch-type filter when it ended on that pitch type.
      const last = r.pitches[r.pitches.length - 1];
      if (!last || !f.pitchTypes.includes(last.pitch.type)) return false;
    }
    return true;
  });
}

/** Describe active filters in plain words for report headers. */
export function describeFilters(f: StatFilters, d: DerivedData): string[] {
  const out: string[] = [];
  if (has(f.seasonIds)) {
    out.push(
      f.seasonIds.map((id) => d.data.seasons.find((s) => s.id === id)?.name ?? id).join(', '),
    );
  } else out.push('All seasons');
  if (f.gameType) out.push(GAME_TYPE_LABELS[f.gameType]);
  if (has(f.opponentTeamIds))
    out.push('vs ' + f.opponentTeamIds.map((id) => d.teamsById.get(id)?.shortName ?? id).join(', '));
  if (has(f.counts)) out.push('Count ' + f.counts.join(', '));
  if (has(f.countGroups)) out.push(f.countGroups.map((g) => COUNT_GROUP_LABELS[g]).join(', '));
  if (has(f.pitchTypes)) out.push(f.pitchTypes.join(', '));
  if (has(f.lineupSpots)) out.push('Spot ' + f.lineupSpots.join(', '));
  if (has(f.runners))
    out.push(
      f.runners
        .map((r) =>
          typeof r === 'object'
            ? `Runners ${r.exact}`
            : { empty: 'Bases empty', on1: 'Runner on 1st', risp: 'RISP', men_on: 'Men on', loaded: 'Bases loaded' }[r],
        )
        .join(', '),
    );
  if (has(f.outs)) out.push(f.outs.map((o) => `${o} out`).join(', '));
  if (has(f.batterSides)) out.push('vs ' + f.batterSides.join('/') + 'HB');
  if (has(f.pitcherHands)) out.push('vs ' + f.pitcherHands.join('/') + 'HP');
  if (has(f.timesThrough)) out.push(f.timesThrough.map((t) => `${t}x thru`).join(', '));
  if (has(f.innings)) out.push('Inn ' + f.innings.join(', '));
  return out;
}
