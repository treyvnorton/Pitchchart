/**
 * Joins stored records into enriched pitch rows and plate-appearance rows that
 * carry everything a filter or report needs (count, situation, handedness,
 * times through the order, score from the batting side's point of view).
 *
 * Pure: takes plain arrays (from the store or from tests), returns plain data.
 */
import type {
  Bats,
  Game,
  Id,
  PAResult,
  Pitch,
  PlateAppearance,
  Player,
  Season,
  Situation,
  Team,
  Throws,
} from '@/data/types';

export interface Dataset {
  teams: Team[];
  seasons: Season[];
  players: Player[];
  games: Game[];
  plateAppearances: PlateAppearance[];
  pitches: Pitch[];
}

export type CountKey = `${0 | 1 | 2 | 3}-${0 | 1 | 2}`;

export const ALL_COUNTS: CountKey[] = [
  '0-0', '0-1', '0-2',
  '1-0', '1-1', '1-2',
  '2-0', '2-1', '2-2',
  '3-0', '3-1', '3-2',
];

/** Runner state as a three-character key: 1st/2nd/3rd, '-' for empty, e.g. '1-3'. */
export type RunnersKey = string;

export function runnersKey(sb: Pick<Situation, 'on1' | 'on2' | 'on3'>): RunnersKey {
  return `${sb.on1 ? '1' : '-'}${sb.on2 ? '2' : '-'}${sb.on3 ? '3' : '-'}`;
}

export interface PitchRow {
  pitch: Pitch;
  pa: PlateAppearance;
  game: Game;
  batter: Player;
  pitcher: Player;
  battingTeamId: Id;
  pitchingTeamId: Id;
  count: CountKey;
  balls: number;
  strikes: number;
  outs: number;
  runners: RunnersKey;
  /** Batting team's runs minus pitching team's runs at the pitch. */
  battingScoreDiff: number;
  /** Side the batter hits from in this matchup (switch hitters bat opposite the pitcher). */
  batterSide: Throws;
  pitcherHand: Throws;
  timesThrough: number;
  isFirstPitchOfPA: boolean;
  isLastPitchOfPA: boolean;
}

export interface PARow {
  pa: PlateAppearance;
  game: Game;
  batter: Player;
  /** Pitcher credited with the result (on the mound when it ended). */
  pitcher: Player;
  battingTeamId: Id;
  pitchingTeamId: Id;
  pitches: PitchRow[];
  /** Every count a pitch was thrown in during the PA (always includes 0-0). */
  countsReached: Set<CountKey>;
  /** Count before the last pitch. */
  finalCount: CountKey;
  /** Situation when the PA ended (the last pitch's scoreboard copy). */
  outs: number;
  runners: RunnersKey;
  battingScoreDiff: number;
  batterSide: Throws;
  pitcherHand: Throws;
  timesThrough: number;
  result?: PAResult;
}

/** Unknown handedness is treated as right-handed (the common case) until set on the roster. */
export function handOf(t: Throws | undefined): Throws {
  return t ?? 'R';
}

export function sideFor(bats: Bats | undefined, pitcherThrows: Throws | undefined): Throws {
  const b = bats ?? 'R';
  if (b === 'S') return handOf(pitcherThrows) === 'R' ? 'L' : 'R';
  return b;
}

export function scoreDiffForBatting(sb: Situation, battingIsOurs: boolean): number {
  return battingIsOurs ? sb.ourRuns - sb.theirRuns : sb.theirRuns - sb.ourRuns;
}

export interface DerivedData {
  data: Dataset;
  teamsById: Map<Id, Team>;
  playersById: Map<Id, Player>;
  gamesById: Map<Id, Game>;
  pitchRows: PitchRow[];
  paRows: PARow[];
  /** The opposing team for a given team in a given game. */
  opponentOf(gameId: Id, teamId: Id): Id;
  ourTeamId: Id;
}

export function countKey(b: number, s: number): CountKey {
  return `${Math.max(0, Math.min(b, 3))}-${Math.max(0, Math.min(s, 2))}` as CountKey;
}

const UNKNOWN_PLAYER = (id: Id, teamId: Id): Player => ({
  id,
  teamId,
  firstName: '',
  lastName: 'Unknown',
  positions: [],
  active: false,
  createdAt: '',
  updatedAt: '',
});

export function derive(data: Dataset): DerivedData {
  const teamsById = new Map(data.teams.map((t) => [t.id, t]));
  const playersById = new Map(data.players.map((p) => [p.id, p]));
  const gamesById = new Map(data.games.map((g) => [g.id, g]));
  const ourTeamId = data.teams.find((t) => t.isOurs)?.id ?? data.games[0]?.teamId ?? '';

  const opponentOf = (gameId: Id, teamId: Id) => {
    const g = gamesById.get(gameId);
    if (!g) return '';
    return teamId === g.teamId ? g.opponentId : g.teamId;
  };

  const pitchesByPa = new Map<Id, Pitch[]>();
  for (const p of data.pitches) {
    const list = pitchesByPa.get(p.plateAppearanceId);
    if (list) list.push(p);
    else pitchesByPa.set(p.plateAppearanceId, [p]);
  }
  for (const list of pitchesByPa.values()) list.sort((a, b) => a.number - b.number);

  // Chronological order within each game, so times through the order counts up.
  const halfOrder = (h: string) => (h === 'top' ? 0 : 1);
  const pas = [...data.plateAppearances].sort((a, b) => {
    if (a.gameId !== b.gameId) return a.gameId < b.gameId ? -1 : 1;
    if (a.inning !== b.inning) return a.inning - b.inning;
    if (a.half !== b.half) return halfOrder(a.half) - halfOrder(b.half);
    if (a.column !== b.column) return a.column - b.column;
    return a.spot - b.spot;
  });

  // Times through the order: the Nth completed PA from a lineup spot in a game.
  const timesSeen = new Map<string, number>();
  const pitchRows: PitchRow[] = [];
  const paRows: PARow[] = [];

  for (const pa of pas) {
    const game = gamesById.get(pa.gameId);
    if (!game) continue;
    const raw = pitchesByPa.get(pa.id) ?? [];
    const battingTeamId = pa.battingTeamId;
    const pitchingTeamId = pa.fieldingTeamId ?? opponentOf(game.id, battingTeamId);
    const batter = playersById.get(pa.batterId) ?? UNKNOWN_PLAYER(pa.batterId, battingTeamId);
    const creditedId = pa.pitcherId ?? raw[raw.length - 1]?.pitcherId;
    if (!creditedId) continue; // nothing thrown and no pitcher: an empty square
    const creditedPitcher = playersById.get(creditedId) ?? UNKNOWN_PLAYER(creditedId, pitchingTeamId);
    const battingIsOurs = battingTeamId === ourTeamId;

    const ttoKey = `${pa.gameId}|${battingTeamId}|${pa.spot}`;
    const timesThrough = (timesSeen.get(ttoKey) ?? 0) + 1;
    if (pa.result !== 'OUT_ON_BASES') timesSeen.set(ttoKey, timesThrough);

    const rows: PitchRow[] = [];
    const countsReached = new Set<CountKey>(['0-0']);
    raw.forEach((p, i) => {
      const pitcher = playersById.get(p.pitcherId) ?? creditedPitcher;
      const count = countKey(p.ballsBefore, p.strikesBefore);
      countsReached.add(count);
      const row: PitchRow = {
        pitch: p,
        pa,
        game,
        batter,
        pitcher,
        battingTeamId,
        pitchingTeamId,
        count,
        balls: p.ballsBefore,
        strikes: p.strikesBefore,
        outs: p.situation.outs,
        runners: runnersKey(p.situation),
        battingScoreDiff: scoreDiffForBatting(p.situation, battingIsOurs),
        batterSide: sideFor(batter.bats, pitcher.throws),
        pitcherHand: handOf(pitcher.throws),
        timesThrough,
        isFirstPitchOfPA: i === 0,
        isLastPitchOfPA: i === raw.length - 1,
      };
      rows.push(row);
      pitchRows.push(row);
    });

    const last = rows[rows.length - 1];
    paRows.push({
      pa,
      game,
      batter,
      pitcher: creditedPitcher,
      battingTeamId,
      pitchingTeamId,
      pitches: rows,
      countsReached,
      finalCount: last ? last.count : '0-0',
      outs: last?.outs ?? 0,
      runners: last?.runners ?? '---',
      battingScoreDiff: last?.battingScoreDiff ?? 0,
      batterSide: sideFor(batter.bats, creditedPitcher.throws),
      pitcherHand: handOf(creditedPitcher.throws),
      timesThrough,
      result: pa.result,
    });
  }

  return { data, teamsById, playersById, gamesById, pitchRows, paRows, opponentOf, ourTeamId };
}
