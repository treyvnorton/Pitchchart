/**
 * Report builders. Each takes the derived data, a subject (player / team / game)
 * and the shared filters, and returns plain table data the screens render.
 */
import {
  ALL_COUNTS,
  type CountKey,
  type DerivedData,
  type PARow,
  type PitchRow,
} from './derive';
import {
  COUNT_GROUP_LABELS,
  type CountGroup,
  countInGroup,
  filterPAs,
  filterPitches,
  runnersMatch,
  type StatFilters,
} from './filters';
import {
  battedBallMix,
  type BattedBallMix,
  battingLine,
  type BattingLine,
  HIT_RESULTS,
  type PitchCounts,
  pitchCounts,
  pitchingLine,
  type PitchingLine,
  rate,
} from './metrics';
import { PITCH_TYPE_CODES as PITCH_TYPES } from '@/data/pitchTypes';
import type { PitchTypeCode as PitchType, Player } from '@/data/types';

const COUNT_GROUPS: CountGroup[] = ['first_pitch', 'ahead', 'even', 'behind', 'two_strikes', 'three_balls'];

// ---------- subject selection ----------

export function hitterRows(d: DerivedData, playerId: string, f: StatFilters) {
  const player = d.playersById.get(playerId)!;
  const pas = filterPAs(
    d.paRows.filter((r) => r.batter.id === playerId),
    f, d, 'batting', player.teamId,
  );
  const pitches = filterPitches(
    d.pitchRows.filter((r) => r.batter.id === playerId),
    f, d, 'batting', player.teamId,
  );
  return { player, pas, pitches };
}

export function pitcherRows(d: DerivedData, playerId: string, f: StatFilters) {
  const player = d.playersById.get(playerId)!;
  const pas = filterPAs(
    d.paRows.filter((r) => r.pitcher.id === playerId),
    f, d, 'pitching', player.teamId,
  );
  const pitches = filterPitches(
    d.pitchRows.filter((r) => r.pitcher.id === playerId),
    f, d, 'pitching', player.teamId,
  );
  return { player, pas, pitches };
}

/**
 * Rows that belong to a team. In a scrimmage both squads are the host team's
 * players, so the host team's totals take in both sides.
 */
function onTeam(r: { game: { teamId: string; gameType?: string }; }, sideTeamId: string, teamId: string) {
  return sideTeamId === teamId || (r.game.gameType === 'scrimmage' && r.game.teamId === teamId);
}

export function teamBattingRows(d: DerivedData, teamId: string, f: StatFilters) {
  return {
    pas: filterPAs(d.paRows.filter((r) => onTeam(r, r.battingTeamId, teamId)), f, d, 'batting', teamId),
    pitches: filterPitches(d.pitchRows.filter((r) => onTeam(r, r.battingTeamId, teamId)), f, d, 'batting', teamId),
  };
}

export function teamPitchingRows(d: DerivedData, teamId: string, f: StatFilters) {
  return {
    pas: filterPAs(d.paRows.filter((r) => onTeam(r, r.pitchingTeamId, teamId)), f, d, 'pitching', teamId),
    pitches: filterPitches(d.pitchRows.filter((r) => onTeam(r, r.pitchingTeamId, teamId)), f, d, 'pitching', teamId),
  };
}

// ---------- hitter reports ----------

export interface CountLineRow {
  key: string;
  label: string;
  line: BattingLine;
}

/** Results after reaching each count (PA counts in every count it passed through). */
export function resultsByCount(pas: PARow[]): { counts: CountLineRow[]; groups: CountLineRow[] } {
  const counts = ALL_COUNTS.map((c) => ({
    key: c,
    label: c,
    line: battingLine(pas.filter((r) => r.countsReached.has(c))),
  }));
  const groups = COUNT_GROUPS.map((g) => ({
    key: g,
    label: COUNT_GROUP_LABELS[g],
    line: battingLine(pas.filter((r) => [...r.countsReached].some((c) => countInGroup(c, g)))),
  }));
  return { counts, groups };
}

export interface PitchTypeHitterRow {
  pitchType: PitchType;
  seen: number;
  seenPct: number | null;
  counts: PitchCounts;
  /** PAs that ended on this pitch type. */
  line: BattingLine;
}

export function hitterByPitchType(pitches: PitchRow[], pas: PARow[]): PitchTypeHitterRow[] {
  const total = pitches.length;
  return PITCH_TYPES.map((t) => {
    const p = pitches.filter((r) => r.pitch.type === t);
    const ended = pas.filter((r) => r.pitches[r.pitches.length - 1]?.pitch.type === t);
    return { pitchType: t, seen: p.length, seenPct: rate(p.length, total), counts: pitchCounts(p), line: battingLine(ended) };
  }).filter((r) => r.seen > 0);
}

export interface SwingDecisions {
  byCount: { count: CountKey; pitches: number; swingPct: number | null; whiffPct: number | null; foulPct: number | null }[];
  firstPitchSwingPct: number | null;
  firstPitchSwings: number;
  firstPitches: number;
  /** Swings in hitter's counts the pitcher is likely to "give in" (2-0, 3-0, 3-1). */
  hittersCountSwingPct: number | null;
  /** Swings while behind (0-1, 0-2, 1-2): the closest proxy to chase until zone location is charted. */
  behindSwingPct: number | null;
  twoStrike: {
    pas: number;
    line: BattingLine;
    pitches: number;
    swingPct: number | null;
    whiffPct: number | null;
    foulPct: number | null;
    /** Average pitches seen once at two strikes. */
    pitchesPerPA: number | null;
  };
}

export function swingDecisions(pitches: PitchRow[], pas: PARow[]): SwingDecisions {
  const byCount = ALL_COUNTS.map((c) => {
    const pc = pitchCounts(pitches.filter((r) => r.count === c));
    return { count: c, pitches: pc.pitches, swingPct: pc.swingPct, whiffPct: pc.whiffPct, foulPct: pc.foulPct };
  });
  const first = pitches.filter((r) => r.isFirstPitchOfPA);
  const firstSw = pitchCounts(first);
  const hc = pitchCounts(pitches.filter((r) => ['2-0', '3-0', '3-1'].includes(r.count)));
  const behind = pitchCounts(pitches.filter((r) => ['0-1', '0-2', '1-2'].includes(r.count)));
  const twoK = pitches.filter((r) => r.strikes === 2);
  const twoKpc = pitchCounts(twoK);
  const twoKpas = pas.filter((r) => [...r.countsReached].some((c) => c.endsWith('-2')));
  return {
    byCount,
    firstPitchSwingPct: firstSw.swingPct,
    firstPitchSwings: firstSw.swings,
    firstPitches: firstSw.pitches,
    hittersCountSwingPct: hc.swingPct,
    behindSwingPct: behind.swingPct,
    twoStrike: {
      pas: twoKpas.length,
      line: battingLine(twoKpas),
      pitches: twoKpc.pitches,
      swingPct: twoKpc.swingPct,
      whiffPct: twoKpc.whiffPct,
      foulPct: twoKpc.foulPct,
      pitchesPerPA: rate(twoKpc.pitches, twoKpas.length),
    },
  };
}

export interface SprayPoint {
  paId: string;
  x: number;
  y: number;
  type: NonNullable<PARow['pa']['battedBallType']>;
  result: string;
  isHit: boolean;
  pitchType?: PitchType;
  count: CountKey;
  batterName: string;
  pitcherName: string;
  date: string;
}

export function sprayChart(pas: PARow[]): { points: SprayPoint[]; mix: BattedBallMix } {
  const points: SprayPoint[] = [];
  for (const r of pas) {
    const loc = r.pa.hitLocation;
    if (!loc || !r.pa.battedBallType) continue;
    const last = r.pitches[r.pitches.length - 1];
    points.push({
      paId: r.pa.id,
      x: loc.x,
      y: loc.y,
      type: r.pa.battedBallType,
      result: r.result ?? '',
      isHit: HIT_RESULTS.includes(r.result!),
      pitchType: last?.pitch.type,
      count: r.finalCount,
      batterName: playerName(r.batter),
      pitcherName: playerName(r.pitcher),
      date: r.game.date,
    });
  }
  return { points, mix: battedBallMix(pas) };
}

export function situational(pas: PARow[]): CountLineRow[] {
  const rows: CountLineRow[] = [];
  const add = (key: string, label: string, sel: (r: PARow) => boolean) =>
    rows.push({ key, label, line: battingLine(pas.filter(sel)) });
  add('all', 'Overall', () => true);
  add('empty', 'Bases empty', (r) => runnersMatch(r.runners, 'empty'));
  add('men_on', 'Men on', (r) => runnersMatch(r.runners, 'men_on'));
  add('risp', 'Runners in scoring position', (r) => runnersMatch(r.runners, 'risp'));
  add('risp2', 'RISP, 2 outs', (r) => runnersMatch(r.runners, 'risp') && r.outs === 2);
  add('loaded', 'Bases loaded', (r) => runnersMatch(r.runners, 'loaded'));
  for (const o of [0, 1, 2]) add(`outs${o}`, `${o} out${o === 1 ? '' : 's'}`, (r) => r.outs === o);
  add('vsL', 'vs LHP', (r) => r.pitcherHand === 'L');
  add('vsR', 'vs RHP', (r) => r.pitcherHand === 'R');
  add('ahead', 'Team ahead', (r) => r.battingScoreDiff > 0);
  add('tied', 'Tied', (r) => r.battingScoreDiff === 0);
  add('behind', 'Team behind', (r) => r.battingScoreDiff < 0);
  return rows;
}

export function byLineupSpot(pas: PARow[]): CountLineRow[] {
  const spots = [...new Set(pas.map((r) => r.pa.spot))].sort((a, b) => a - b);
  return spots.map((s) => ({ key: String(s), label: `Batting ${ordinal(s)}`, line: battingLine(pas.filter((r) => r.pa.spot === s)) }));
}

// ---------- pitcher reports ----------

export interface MixRow {
  key: string;
  label: string;
  total: number;
  /** Share of each pitch type in this row (null when the row has no pitches). */
  pct: Record<PitchType, number | null>;
  n: Record<PitchType, number>;
}

export function mixRow(key: string, label: string, rows: PitchRow[]): MixRow {
  const n = Object.fromEntries(PITCH_TYPES.map((t) => [t, 0])) as Record<PitchType, number>;
  for (const r of rows) n[r.pitch.type]++;
  const pct = Object.fromEntries(PITCH_TYPES.map((t) => [t, rate(n[t], rows.length)])) as MixRow['pct'];
  return { key, label, total: rows.length, pct, n };
}

/** Pitch types actually used in a set of rows, in the standard order. */
export function usedPitchTypes(rows: PitchRow[]): PitchType[] {
  const used = new Set(rows.map((r) => r.pitch.type));
  return PITCH_TYPES.filter((t) => used.has(t));
}

/** The core tendency report: percent of each pitch type in each of the 12 counts. */
export function pitchMixByCount(pitches: PitchRow[]): { overall: MixRow; counts: MixRow[]; groups: MixRow[] } {
  return {
    overall: mixRow('all', 'All counts', pitches),
    counts: ALL_COUNTS.map((c) => mixRow(c, c, pitches.filter((r) => r.count === c))),
    groups: COUNT_GROUPS.map((g) =>
      mixRow(g, pitcherCountLabel(g), pitches.filter((r) => countInGroup(r.count, g))),
    ),
  };
}

/** Count groups relabeled from the pitcher's side (hitter ahead = pitcher behind). */
function pitcherCountLabel(g: CountGroup): string {
  return { first_pitch: 'First pitch', ahead: 'Pitcher behind', even: 'Even', behind: 'Pitcher ahead', two_strikes: 'Two strikes', three_balls: 'Three balls' }[g];
}

export type MixDimension = 'runners' | 'outs' | 'lineupSpot' | 'batterSide' | 'timesThrough' | 'inning' | 'score';

export const MIX_DIMENSION_LABELS: Record<MixDimension, string> = {
  runners: 'Runners on base',
  outs: 'Outs',
  lineupSpot: 'Lineup spot',
  batterSide: 'Batter handedness',
  timesThrough: 'Times through the order',
  inning: 'Inning',
  score: 'Score',
};

export function pitchMixBy(pitches: PitchRow[], dim: MixDimension): MixRow[] {
  const groups: [string, string, (r: PitchRow) => boolean][] = [];
  switch (dim) {
    case 'runners':
      groups.push(
        ['empty', 'Bases empty', (r) => runnersMatch(r.runners, 'empty')],
        ['on1', 'Runner on 1st only', (r) => runnersMatch(r.runners, 'on1')],
        ['risp', 'Runners in scoring position', (r) => runnersMatch(r.runners, 'risp')],
        ['loaded', 'Bases loaded', (r) => runnersMatch(r.runners, 'loaded')],
      );
      break;
    case 'outs':
      for (const o of [0, 1, 2]) groups.push([String(o), `${o} out${o === 1 ? '' : 's'}`, (r) => r.outs === o]);
      break;
    case 'lineupSpot':
      for (let s = 1; s <= 9; s++) groups.push([String(s), `${ordinal(s)} hitter`, (r) => r.pa.spot === s]);
      break;
    case 'batterSide':
      groups.push(['L', 'vs LHB', (r) => r.batterSide === 'L'], ['R', 'vs RHB', (r) => r.batterSide === 'R']);
      break;
    case 'timesThrough':
      for (const t of [1, 2, 3]) groups.push([String(t), `${ordinal(t)} time through`, (r) => (t === 3 ? r.timesThrough >= 3 : r.timesThrough === t)]);
      break;
    case 'inning': {
      const innings = [...new Set(pitches.map((r) => r.pa.inning))].sort((a, b) => a - b);
      for (const i of innings) groups.push([String(i), `Inning ${i}`, (r) => r.pa.inning === i]);
      break;
    }
    case 'score':
      // From the pitching side: battingScoreDiff < 0 means the pitcher's team leads.
      groups.push(
        ['ahead', 'Pitcher\u2019s team ahead', (r) => r.battingScoreDiff < 0],
        ['tied', 'Tied', (r) => r.battingScoreDiff === 0],
        ['behind', 'Pitcher\u2019s team behind', (r) => r.battingScoreDiff > 0],
      );
      break;
  }
  return groups.map(([k, l, sel]) => mixRow(k, l, pitches.filter(sel)));
}

export interface PitchTypeResultRow {
  pitchType: PitchType;
  usagePct: number | null;
  counts: PitchCounts;
  /** Results on PAs that ended on this pitch type. */
  allowed: BattingLine;
  mix: BattedBallMix;
}

export function pitchResultsByType(pitches: PitchRow[], pas: PARow[]): PitchTypeResultRow[] {
  return usedPitchTypes(pitches).map((t) => {
    const p = pitches.filter((r) => r.pitch.type === t);
    const ended = pas.filter((r) => r.pitches[r.pitches.length - 1]?.pitch.type === t);
    return {
      pitchType: t,
      usagePct: rate(p.length, pitches.length),
      counts: pitchCounts(p),
      allowed: battingLine(ended),
      mix: battedBallMix(ended),
    };
  });
}

export interface StrikeRateReport {
  overall: PitchCounts;
  firstPitch: PitchCounts;
  /** PAs where the first two pitches were strikes (0-2 reached). */
  reached02: { pas: number; line: BattingLine };
  reached30: { pas: number; line: BattingLine };
  /** Share of PAs that got to 1-1 and went to 1-2 rather than 2-1. */
  won11: number | null;
  byType: { pitchType: PitchType; counts: PitchCounts }[];
  /** First-pitch strike rate by pitch type. */
  firstPitchByType: { pitchType: PitchType; counts: PitchCounts }[];
}

export function strikeRate(pitches: PitchRow[], pas: PARow[]): StrikeRateReport {
  const first = pitches.filter((r) => r.isFirstPitchOfPA);
  const at = (c: CountKey) => pas.filter((r) => r.countsReached.has(c));
  const r11 = at('1-1');
  const won = r11.filter((r) => r.countsReached.has('1-2') || (r.finalCount === '1-1' && ['K', 'KL'].includes(r.result!))).length;
  const decided = r11.filter((r) => r.countsReached.has('1-2') || r.countsReached.has('2-1')).length;
  return {
    overall: pitchCounts(pitches),
    firstPitch: pitchCounts(first),
    reached02: { pas: at('0-2').length, line: battingLine(at('0-2')) },
    reached30: { pas: at('3-0').length, line: battingLine(at('3-0')) },
    won11: rate(won, decided),
    byType: usedPitchTypes(pitches).map((t) => ({ pitchType: t, counts: pitchCounts(pitches.filter((r) => r.pitch.type === t)) })),
    firstPitchByType: usedPitchTypes(first).map((t) => ({ pitchType: t, counts: pitchCounts(first.filter((r) => r.pitch.type === t)) })),
  };
}

export interface WorkloadGameRow {
  gameId: string;
  date: string;
  opponent: string;
  line: PitchingLine;
  byInning: { inning: number; pitches: number; strikes: number }[];
}

export interface WorkloadReport {
  totals: PitchingLine;
  games: WorkloadGameRow[];
  avgPitchesPerGame: number | null;
  maxPitches: number;
}

export function workload(d: DerivedData, pitches: PitchRow[], pas: PARow[], teamId: string): WorkloadReport {
  const gameIds = [...new Set(pitches.map((r) => r.game.id))];
  const games = gameIds
    .map((gid) => {
      const p = pitches.filter((r) => r.game.id === gid);
      const a = pas.filter((r) => r.game.id === gid);
      const game = d.gamesById.get(gid)!;
      const innings = [...new Set(p.map((r) => r.pa.inning))].sort((x, y) => x - y);
      return {
        gameId: gid,
        date: game.date,
        opponent: d.teamsById.get(d.opponentOf(gid, teamId))?.shortName ?? '',
        line: pitchingLine(a, p),
        byInning: innings.map((i) => {
          const pc = pitchCounts(p.filter((r) => r.pa.inning === i));
          return { inning: i, pitches: pc.pitches, strikes: pc.strikes };
        }),
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  return {
    totals: pitchingLine(pas, pitches),
    games,
    avgPitchesPerGame: rate(pitches.length, games.length),
    maxPitches: Math.max(0, ...games.map((g) => g.line.pitches)),
  };
}

export function resultsAllowedByCount(pas: PARow[]) {
  return resultsByCount(pas);
}

// ---------- team / game / scouting ----------

export interface PlayerLineRow<L> {
  player: Player;
  line: L;
}

export function teamBattingByPlayer(d: DerivedData, teamId: string, f: StatFilters): PlayerLineRow<BattingLine>[] {
  const { pas } = teamBattingRows(d, teamId, f);
  const ids = [...new Set(pas.map((r) => r.batter.id))];
  return ids
    .map((id) => ({ player: d.playersById.get(id)!, line: battingLine(pas.filter((r) => r.batter.id === id)) }))
    .sort((a, b) => b.line.PA - a.line.PA);
}

export function teamPitchingByPlayer(d: DerivedData, teamId: string, f: StatFilters): PlayerLineRow<PitchingLine>[] {
  const { pas, pitches } = teamPitchingRows(d, teamId, f);
  const ids = [...new Set(pitches.map((r) => r.pitcher.id))];
  return ids
    .map((id) => ({
      player: d.playersById.get(id)!,
      line: pitchingLine(pas.filter((r) => r.pitcher.id === id), pitches.filter((r) => r.pitcher.id === id)),
    }))
    .sort((a, b) => b.line.pitches - a.line.pitches);
}

export interface LineScore {
  innings: number[];
  /** Runs by inning for the away and home team (null for an unplayed bottom half). */
  away: { teamId: string; name: string; runs: (number | null)[]; total: number };
  home: { teamId: string; name: string; runs: (number | null)[]; total: number };
}

/**
 * Line score from the scoreboard snapshots saved on each pitch. Runs that score
 * after the last pitch of the game (e.g. a walk-off) only show up if the charter
 * set the final score; the game summary lets them edit it.
 */
export function lineScore(
  d: DerivedData,
  gameId: string,
  finalScore?: { ourRuns: number; theirRuns: number },
): LineScore {
  const game = d.gamesById.get(gameId)!;
  const pitches = d.pitchRows.filter((r) => r.game.id === gameId);
  const ours = game.teamId;
  const awayId = game.homeAway === 'home' ? game.opponentId : ours;
  const homeId = game.homeAway === 'home' ? ours : game.opponentId;
  const maxInning = Math.max(game.inningsScheduled, ...pitches.map((r) => r.pa.inning));
  const innings = Array.from({ length: maxInning }, (_, i) => i + 1);
  // Runs at the start of each half = snapshot on its first pitch; at the end = start of the next half.
  const halfKey = (inning: number, half: string) => inning * 2 + (half === 'top' ? 0 : 1);
  const snap = new Map<number, { our: number; their: number }>();
  // pitchRows are chronological, so the first row seen for a half is its first pitch.
  for (const r of pitches) {
    const k = halfKey(r.pa.inning, r.pa.half);
    if (!snap.has(k)) snap.set(k, { our: r.pitch.situation.ourRuns, their: r.pitch.situation.theirRuns });
  }
  // Final totals: the largest snapshot, or the stored final score if present.
  let finalOur = 0;
  let finalTheir = 0;
  for (const r of pitches) {
    finalOur = Math.max(finalOur, r.pitch.situation.ourRuns);
    finalTheir = Math.max(finalTheir, r.pitch.situation.theirRuns);
  }
  if (finalScore) {
    finalOur = Math.max(finalOur, finalScore.ourRuns);
    finalTheir = Math.max(finalTheir, finalScore.theirRuns);
  }
  const keys = [...snap.keys()].sort((a, b) => a - b);
  const runsIn = (k: number, teamIsOurs: boolean) => {
    const start = snap.get(k);
    if (!start) return null;
    const idx = keys.indexOf(k);
    const next = idx + 1 < keys.length ? snap.get(keys[idx + 1])! : { our: finalOur, their: finalTheir };
    return teamIsOurs ? next.our - start.our : next.their - start.their;
  };
  const awayRuns = innings.map((i) => runsIn(halfKey(i, 'top'), awayId === ours));
  const homeRuns = innings.map((i) => runsIn(halfKey(i, 'bottom'), homeId === ours));
  // Totals follow the scoreboard (the charter's final word), even if a half had no charted pitches.
  const total = (xs: (number | null)[], isOurs: boolean) =>
    Math.max(xs.reduce<number>((t, x) => t + (x ?? 0), 0), isOurs ? finalOur : finalTheir);
  return {
    innings,
    away: { teamId: awayId, name: d.teamsById.get(awayId)?.shortName ?? '', runs: awayRuns, total: total(awayRuns, awayId === ours) },
    home: { teamId: homeId, name: d.teamsById.get(homeId)?.shortName ?? '', runs: homeRuns, total: total(homeRuns, homeId === ours) },
  };
}

export interface GameBatterRow {
  player: Player;
  lineupSpot: number;
  line: BattingLine;
  /** One entry per PA: result plus the pitch sequence, e.g. "1B · FB B, CB S, FB X". */
  atBats: { inning: number; result: string; count: CountKey; sequence: string; battedBallType?: string }[];
}

export interface GameReport {
  lineScore: LineScore;
  sides: {
    teamId: string;
    name: string;
    batters: GameBatterRow[];
    /** Pitchers who faced this side. */
    opposingPitchers: PlayerLineRow<PitchingLine>[];
    totals: BattingLine;
  }[];
}

export function gameReport(
  d: DerivedData,
  gameId: string,
  finalScore?: { ourRuns: number; theirRuns: number },
): GameReport {
  const game = d.gamesById.get(gameId)!;
  const ls = lineScore(d, gameId, finalScore);
  const sideFor = (teamId: string) => {
    const pas = d.paRows.filter((r) => r.game.id === gameId && r.battingTeamId === teamId);
    const pitches = d.pitchRows.filter((r) => r.game.id === gameId && r.battingTeamId === teamId);
    const batterIds = [...new Set(pas.map((r) => r.batter.id))];
    const batters = batterIds
      .map((id) => {
        const mine = pas.filter((r) => r.batter.id === id);
        return {
          player: d.playersById.get(id)!,
          lineupSpot: mine[0].pa.spot,
          line: battingLine(mine),
          atBats: mine.map((r) => ({
            inning: r.pa.inning,
            result: r.result ?? '…',
            count: r.finalCount,
            battedBallType: r.pa.battedBallType,
            sequence: r.pitches.map((p) => `${p.pitch.type} ${p.pitch.result}`).join(', '),
          })),
        };
      })
      .sort((a, b) => a.lineupSpot - b.lineupSpot);
    const pitcherIds = [...new Set(pitches.map((r) => r.pitcher.id))];
    return {
      teamId,
      name: d.teamsById.get(teamId)?.name ?? '',
      batters,
      opposingPitchers: pitcherIds.map((id) => ({
        player: d.playersById.get(id)!,
        line: pitchingLine(pas.filter((r) => r.pitcher.id === id), pitches.filter((r) => r.pitcher.id === id)),
      })),
      totals: battingLine(pas),
    };
  };
  const awayId = game.homeAway === 'home' ? game.opponentId : game.teamId;
  const homeId = game.homeAway === 'home' ? game.teamId : game.opponentId;
  return { lineScore: ls, sides: [sideFor(awayId), sideFor(homeId)] };
}

export interface ScoutingHitter {
  player: Player;
  line: BattingLine;
  /** Swing and whiff by pitch type. */
  byPitchType: PitchTypeHitterRow[];
  firstPitchSwingPct: number | null;
  twoStrikeWhiffPct: number | null;
  mix: BattedBallMix;
  /** Plain-language notes generated from the numbers (e.g. "Chases CB with two strikes"). */
  notes: string[];
}

export interface ScoutingPitcher {
  player: Player;
  line: PitchingLine;
  mixByCount: ReturnType<typeof pitchMixByCount>;
  types: PitchType[];
  firstPitchStrikePct: number | null;
  notes: string[];
}

export interface ScoutingReport {
  opponentId: string;
  opponentName: string;
  games: { id: string; date: string }[];
  hitters: ScoutingHitter[];
  pitchers: ScoutingPitcher[];
}

export function scoutingReport(d: DerivedData, opponentId: string, f: StatFilters): ScoutingReport {
  const bat = teamBattingRows(d, opponentId, f);
  const pit = teamPitchingRows(d, opponentId, f);
  const games = [...new Set([...bat.pas, ...pit.pas].map((r) => r.game.id))]
    .map((id) => ({ id, date: d.gamesById.get(id)!.date }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  const hitterIds = [...new Set(bat.pas.map((r) => r.batter.id))];
  const hitters = hitterIds
    .map((id) => {
      const pas = bat.pas.filter((r) => r.batter.id === id);
      const pitches = bat.pitches.filter((r) => r.batter.id === id);
      const byType = hitterByPitchType(pitches, pas);
      const sd = swingDecisions(pitches, pas);
      const mix = battedBallMix(pas);
      return {
        player: d.playersById.get(id)!,
        line: battingLine(pas),
        byPitchType: byType,
        firstPitchSwingPct: sd.firstPitchSwingPct,
        twoStrikeWhiffPct: sd.twoStrike.whiffPct,
        mix,
        notes: hitterNotes(byType, sd, mix),
      };
    })
    .sort((a, b) => ((a.player.number ?? '') < (b.player.number ?? '') ? -1 : 1))
    .sort((a, b) => b.line.PA - a.line.PA);

  const pitcherIds = [...new Set(pit.pitches.map((r) => r.pitcher.id))];
  const pitchers = pitcherIds
    .map((id) => {
      const pitches = pit.pitches.filter((r) => r.pitcher.id === id);
      const pas = pit.pas.filter((r) => r.pitcher.id === id);
      const mbc = pitchMixByCount(pitches);
      const sr = strikeRate(pitches, pas);
      return {
        player: d.playersById.get(id)!,
        line: pitchingLine(pas, pitches),
        mixByCount: mbc,
        types: usedPitchTypes(pitches),
        firstPitchStrikePct: sr.firstPitch.strikePct,
        notes: pitcherNotes(mbc, sr),
      };
    })
    .sort((a, b) => b.line.pitches - a.line.pitches);

  return {
    opponentId,
    opponentName: d.teamsById.get(opponentId)?.name ?? '',
    games,
    hitters,
    pitchers,
  };
}

const MIN_SAMPLE = 6;

function pct(v: number | null) {
  return v === null ? '—' : `${Math.round(v * 100)}%`;
}

export function hitterNotes(byType: PitchTypeHitterRow[], sd: SwingDecisions, mix: BattedBallMix): string[] {
  const notes: string[] = [];
  if (sd.firstPitches >= MIN_SAMPLE && sd.firstPitchSwingPct !== null) {
    if (sd.firstPitchSwingPct >= 0.45) notes.push(`Aggressive early: swings at ${pct(sd.firstPitchSwingPct)} of first pitches`);
    else if (sd.firstPitchSwingPct <= 0.15) notes.push(`Takes the first pitch (${pct(sd.firstPitchSwingPct)} swing)`);
  }
  for (const r of byType) {
    if (r.counts.swings >= MIN_SAMPLE && r.counts.whiffPct !== null && r.counts.whiffPct >= 0.4)
      notes.push(`Misses ${r.pitchType}: ${pct(r.counts.whiffPct)} whiff on ${r.counts.swings} swings`);
  }
  if (sd.twoStrike.pas >= MIN_SAMPLE && sd.twoStrike.line.Kpct !== null && sd.twoStrike.line.Kpct >= 0.5)
    notes.push(`Strikes out in ${pct(sd.twoStrike.line.Kpct)} of two-strike PAs`);
  if (mix.total >= MIN_SAMPLE) {
    if ((mix.pct.ground ?? 0) >= 0.55) notes.push(`Ground-ball hitter (${pct(mix.pct.ground)} GB)`);
    if ((mix.pct.fly ?? 0) >= 0.5) notes.push(`Lifts the ball (${pct(mix.pct.fly)} FB)`);
  }
  return notes;
}

export function pitcherNotes(mbc: ReturnType<typeof pitchMixByCount>, sr: StrikeRateReport): string[] {
  const notes: string[] = [];
  const top = (row: MixRow) => {
    let best: PitchType | null = null;
    for (const t of PITCH_TYPES) if (row.n[t] > 0 && (best === null || row.n[t] > row.n[best])) best = t;
    return best;
  };
  const fp = mbc.counts.find((r) => r.key === '0-0')!;
  const fpTop = top(fp);
  if (fp.total >= MIN_SAMPLE && fpTop) notes.push(`First pitch: ${fpTop} ${pct(fp.pct[fpTop])}`);
  const twoK = mbc.groups.find((r) => r.key === 'two_strikes')!;
  const twoKTop = top(twoK);
  if (twoK.total >= MIN_SAMPLE && twoKTop) notes.push(`Two strikes: ${twoKTop} ${pct(twoK.pct[twoKTop])}`);
  const behind = mbc.groups.find((r) => r.key === 'ahead')!; // hitter ahead = pitcher behind
  const behindTop = top(behind);
  if (behind.total >= MIN_SAMPLE && behindTop) notes.push(`Behind in the count: ${behindTop} ${pct(behind.pct[behindTop])}`);
  if (sr.firstPitch.pitches >= MIN_SAMPLE) notes.push(`First-pitch strikes ${pct(sr.firstPitch.strikePct)}`);
  return notes;
}

// ---------- helpers ----------

export function playerName(p: Player): string {
  return `${p.firstName} ${p.lastName}`;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
