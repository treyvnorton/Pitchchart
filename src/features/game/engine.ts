/**
 * In-game charting engine: every action the charter takes on the sheet.
 * Pure logic on top of the store, so it is unit tested without any UI.
 *
 * A "square" is one at-bat box on a sheet: (battingTeamId, spot, column).
 * A plate appearance (PA) is created the first time something is recorded in
 * a square, with the batter currently in that lineup spot and the inning and
 * half from the scoreboard.
 */
import { isBallResult } from '@/data/pitchTypes';
import {
  create,
  currentLineup,
  getScoreboard,
  otherTeamId,
  setScoreboard,
  update,
} from '@/data/repo';
import { getRecord, getTable, remove, transact } from '@/data/store';
import type {
  BattedBallType,
  FieldPoint,
  Game,
  GameEndReason,
  Id,
  PAResult,
  Pitch,
  PitchResult,
  PitchTypeCode,
  PitchingAppearance,
  PlateAppearance,
  Scoreboard,
} from '@/data/types';

export interface SquareKey {
  battingTeamId: Id;
  spot: number;
  column: number;
}

export const SPOTS = 9;
export const COLUMNS_PER_PAGE = 5;

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

export function findPA(gameId: Id, key: SquareKey): PlateAppearance | undefined {
  return getTable('plateAppearances').find(
    (p) =>
      p.gameId === gameId &&
      p.battingTeamId === key.battingTeamId &&
      p.spot === key.spot &&
      p.column === key.column,
  );
}

export function pitchesOf(paId: Id | undefined): Pitch[] {
  if (!paId) return [];
  return getTable('pitches')
    .filter((p) => p.plateAppearanceId === paId)
    .sort((a, b) => a.number - b.number);
}

export interface Count {
  balls: number;
  strikes: number;
}

/** Count after the given pitches. Fouls with two strikes don't add a strike;
 * a hit by pitch ends the at-bat without changing the count. */
export function countAfter(pitches: Pick<Pitch, 'result'>[]): Count {
  let balls = 0;
  let strikes = 0;
  for (const p of pitches) {
    if (p.result === 'B') balls++;
    else if (p.result === 'C' || p.result === 'S') strikes++;
    else if (p.result === 'F' && strikes < 2) strikes++;
  }
  return { balls: Math.min(balls, 4), strikes: Math.min(strikes, 3) };
}

/** Result implied by the last pitch alone (BB, HBP, K, KL), if any. */
export function autoResult(pitches: Pick<Pitch, 'result'>[]): PAResult | undefined {
  if (pitches.length === 0) return undefined;
  const last = pitches[pitches.length - 1];
  if (last.result === 'HB') return 'HBP';
  const c = countAfter(pitches);
  if (c.balls >= 4) return 'BB';
  if (c.strikes >= 3) return last.result === 'C' ? 'KL' : 'K';
  return undefined;
}

/** True when the last pitch was put in play and the result isn't picked yet. */
export function awaitingBallInPlay(pa: PlateAppearance | undefined, pitches: Pitch[]): boolean {
  if (!pa || pa.result) return false;
  return pitches.length > 0 && pitches[pitches.length - 1].result === 'X';
}

export function isClosed(pa: PlateAppearance | undefined): boolean {
  return !!pa?.result;
}

/** The pitcher currently on the mound for a team (latest appearance). */
export function currentPitcherAppearance(gameId: Id, teamId: Id): PitchingAppearance | undefined {
  let best: PitchingAppearance | undefined;
  for (const a of getTable('pitchingAppearances')) {
    if (a.gameId !== gameId || a.teamId !== teamId) continue;
    if (!best || a.order > best.order) best = a;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Squares and navigation
// ---------------------------------------------------------------------------

function lastUsedColumn(gameId: Id, battingTeamId: Id, spot: number): number {
  let max = 0;
  for (const p of getTable('plateAppearances')) {
    if (p.gameId === gameId && p.battingTeamId === battingTeamId && p.spot === spot) {
      max = Math.max(max, p.column);
    }
  }
  return max;
}

/** Square for the next batter after `key` (swipe up). */
export function nextSquare(gameId: Id, key: SquareKey): SquareKey {
  const pa = findPA(gameId, key);
  if (pa?.result === 'OUT_ON_BASES') {
    // Same batter leads off the next inning with a fresh count.
    return { ...key, column: key.column + 1 };
  }
  const wrap = key.spot >= SPOTS;
  const spot = wrap ? 1 : key.spot + 1;
  const base = wrap ? key.column + 1 : key.column;
  const column = Math.max(base, lastUsedColumn(gameId, key.battingTeamId, spot) + 1);
  return { battingTeamId: key.battingTeamId, spot, column };
}

/** Square for the previous batter (swipe down). */
export function prevSquare(key: SquareKey): SquareKey {
  if (key.spot > 1) return { ...key, spot: key.spot - 1 };
  if (key.column > 1) return { ...key, spot: SPOTS, column: key.column - 1 };
  return key;
}

/** Where a team's sheet should open: the square after its latest PA. */
export function upNextSquare(gameId: Id, battingTeamId: Id): SquareKey {
  let latest: PlateAppearance | undefined;
  for (const p of getTable('plateAppearances')) {
    if (p.gameId !== gameId || p.battingTeamId !== battingTeamId) continue;
    if (!latest || p.createdAt > latest.createdAt || (p.createdAt === latest.createdAt && p.column > latest.column)) {
      latest = p;
    }
  }
  if (!latest) return { battingTeamId, spot: 1, column: 1 };
  const key = { battingTeamId, spot: latest.spot, column: latest.column };
  return latest.result ? nextSquare(gameId, key) : key;
}

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------

function situationOf(sb: Scoreboard) {
  const { gameId: _g, ...rest } = sb;
  return rest;
}

/** Get the PA for a square, creating it from the current situation if needed. */
export function ensurePA(game: Game, key: SquareKey): PlateAppearance {
  const existing = findPA(game.id, key);
  if (existing) return existing;
  const sb = getScoreboard(game.id);
  const lineup = currentLineup(getTable('lineupSlots'), game.id, key.battingTeamId);
  const batterId = lineup.get(key.spot)?.playerId ?? '';
  return create('plateAppearances', {
    gameId: game.id,
    battingTeamId: key.battingTeamId,
    fieldingTeamId: otherTeamId(game, key.battingTeamId),
    inning: sb.inning,
    half: sb.half,
    batterId,
    spot: key.spot,
    column: key.column,
  });
}

/** Close or reopen a PA based on its pitches (auto BB / HBP / K / KL). */
function applyAutoResult(game: Game, pa: PlateAppearance) {
  const pitches = pitchesOf(pa.id);
  const auto = autoResult(pitches);
  const c = countAfter(pitches);
  const pitcher = currentPitcherAppearance(game.id, pa.fieldingTeamId)?.pitcherId;
  const autoCodes: PAResult[] = ['BB', 'HBP', 'K', 'KL'];
  if (auto) {
    update('plateAppearances', pa.id, {
      result: auto,
      endBalls: c.balls,
      endStrikes: c.strikes,
      pitcherId: pitches[pitches.length - 1]?.pitcherId ?? pitcher,
    });
  } else if (pa.result && autoCodes.includes(pa.result)) {
    update('plateAppearances', pa.id, {
      result: undefined,
      endBalls: undefined,
      endStrikes: undefined,
      pitcherId: undefined,
    });
  }
}

export interface PitchInput {
  type: PitchTypeCode;
  result: PitchResult;
}

/**
 * Record the next pitch in a square. Returns the pitch, or undefined if the
 * at-bat is already over.
 */
export function recordPitch(game: Game, key: SquareKey, input: PitchInput): Pitch | undefined {
  return transact(() => {
    const pa = ensurePA(game, key);
    const pitches = pitchesOf(pa.id);
    if (pa.result || awaitingBallInPlay(pa, pitches)) return undefined;
    const count = countAfter(pitches);
    const sb = getScoreboard(game.id);
    const pitcherId = currentPitcherAppearance(game.id, pa.fieldingTeamId)?.pitcherId ?? '';
    const pitch = create('pitches', {
      gameId: game.id,
      plateAppearanceId: pa.id,
      pitcherId,
      batterId: pa.batterId,
      battingTeamId: pa.battingTeamId,
      fieldingTeamId: pa.fieldingTeamId,
      number: pitches.length + 1,
      ballsBefore: count.balls,
      strikesBefore: count.strikes,
      type: input.type,
      result: input.result,
      spot: pa.spot,
      situation: situationOf(sb),
    });
    applyAutoResult(game, getRecord('plateAppearances', pa.id)!);
    return pitch;
  });
}

/** Change a recorded pitch's type, or switch a ball to/from hit by pitch. */
export function editPitch(game: Game, pitchId: Id, patch: { type?: PitchTypeCode; hbp?: boolean }) {
  transact(() => {
    const pitch = getRecord('pitches', pitchId);
    if (!pitch) return;
    const next: Partial<Pitch> = {};
    if (patch.type) next.type = patch.type;
    if (patch.hbp !== undefined && isBallResult(pitch.result)) {
      const pitches = pitchesOf(pitch.plateAppearanceId);
      const isLast = pitches[pitches.length - 1]?.id === pitch.id;
      // Only the last pitch of an at-bat can become a hit by pitch.
      if (isLast) next.result = patch.hbp ? 'HB' : 'B';
    }
    update('pitches', pitchId, next);
    const pa = getRecord('plateAppearances', pitch.plateAppearanceId);
    if (pa) applyAutoResult(game, pa);
  });
}

/** Save the batted ball after an in-play pitch: type and where it went. */
export function setBattedBall(paId: Id, type: BattedBallType, location: FieldPoint) {
  update('plateAppearances', paId, { battedBallType: type, hitLocation: location });
}

/** Set the ball-in-play outcome (or an Other outcome), closing the at-bat. */
export function setOutcome(game: Game, paId: Id, result: PAResult, notation?: string) {
  const pa = getRecord('plateAppearances', paId);
  if (!pa) return;
  const pitches = pitchesOf(paId);
  const c = countAfter(pitches);
  const pitcherId = currentPitcherAppearance(game.id, pa.fieldingTeamId)?.pitcherId;
  update('plateAppearances', paId, {
    result,
    notation: notation?.trim() || undefined,
    endBalls: c.balls,
    endStrikes: c.strikes,
    pitcherId,
  });
}

/** Rare outcomes behind the Other button. Creates the PA if no pitch yet. */
export function setOtherOutcome(game: Game, key: SquareKey, result: PAResult) {
  transact(() => {
    const pa = ensurePA(game, key);
    setOutcome(game, pa.id, result);
  });
}

export function setNotation(paId: Id, notation: string) {
  update('plateAppearances', paId, { notation: notation.trim() || undefined });
}

/**
 * Undo the last thing recorded in a square: the result, then the batted
 * ball line, then the last pitch. Removes the PA when it becomes empty.
 * Returns a short description of what was undone, or undefined.
 */
export function undoLast(game: Game, key: SquareKey): string | undefined {
  return transact(() => {
    const pa = findPA(game.id, key);
    if (!pa) return undefined;
    const pitches = pitchesOf(pa.id);
    const auto = autoResult(pitches);
    if (pa.result && pa.result !== auto) {
      update('plateAppearances', pa.id, {
        result: undefined,
        notation: undefined,
        endBalls: undefined,
        endStrikes: undefined,
        pitcherId: undefined,
      });
      return 'result';
    }
    if (pa.battedBallType || pa.hitLocation) {
      update('plateAppearances', pa.id, { battedBallType: undefined, hitLocation: undefined });
      return 'line';
    }
    const last = pitches[pitches.length - 1];
    if (last) {
      remove('pitches', last.id);
      const after = getRecord('plateAppearances', pa.id)!;
      if (pitches.length === 1) {
        remove('plateAppearances', pa.id);
      } else {
        applyAutoResult(game, after);
      }
      return 'pitch';
    }
    remove('plateAppearances', pa.id);
    return 'square';
  });
}

// ---------------------------------------------------------------------------
// Scoreboard
// ---------------------------------------------------------------------------

export function updateScoreboard(gameId: Id, patch: Partial<Scoreboard>): Scoreboard {
  const next = { ...getScoreboard(gameId), ...patch, gameId };
  setScoreboard(next);
  return next;
}

/** Move to the next half inning: outs and bases reset, runs stay. */
export function advanceHalfInning(gameId: Id): Scoreboard {
  const sb = getScoreboard(gameId);
  const next: Scoreboard =
    sb.half === 'top'
      ? { ...sb, half: 'bottom', outs: 0, on1: false, on2: false, on3: false }
      : { ...sb, half: 'top', inning: sb.inning + 1, outs: 0, on1: false, on2: false, on3: false };
  setScoreboard(next);
  return next;
}

/** Step back one half inning (to fix a mistaken flip). Outs/bases unchanged. */
export function previousHalfInning(gameId: Id): Scoreboard {
  const sb = getScoreboard(gameId);
  if (sb.inning === 1 && sb.half === 'top') return sb;
  const next: Scoreboard =
    sb.half === 'bottom' ? { ...sb, half: 'top' } : { ...sb, half: 'bottom', inning: sb.inning - 1 };
  setScoreboard(next);
  return next;
}

/**
 * Tap on out dot n (1..3). Tapping the dot that is the current count clears
 * it back one; tapping dot 3 ends the half inning. Returns true when the half
 * inning ended.
 */
export function tapOut(gameId: Id, n: 1 | 2 | 3): boolean {
  if (n === 3) {
    advanceHalfInning(gameId);
    return true;
  }
  const sb = getScoreboard(gameId);
  updateScoreboard(gameId, { outs: sb.outs === n ? n - 1 : n });
  return false;
}

export function toggleBase(gameId: Id, base: 1 | 2 | 3) {
  const sb = getScoreboard(gameId);
  const k = (`on${base}` as 'on1' | 'on2' | 'on3');
  updateScoreboard(gameId, { [k]: !sb[k] } as Partial<Scoreboard>);
}

export function changeRuns(gameId: Id, side: 'ours' | 'theirs', delta: number) {
  const sb = getScoreboard(gameId);
  const k = side === 'ours' ? 'ourRuns' : 'theirRuns';
  updateScoreboard(gameId, { [k]: Math.max(0, sb[k] + delta) } as Partial<Scoreboard>);
}

// ---------------------------------------------------------------------------
// Mid-game changes
// ---------------------------------------------------------------------------

/** Put a new pitcher on the mound for a team. Every later pitch is theirs. */
export function changePitcher(gameId: Id, teamId: Id, pitcherId: Id) {
  transact(() => {
    const cur = currentPitcherAppearance(gameId, teamId);
    if (cur?.pitcherId === pitcherId) return;
    const inning = getScoreboard(gameId).inning;
    if (cur) update('pitchingAppearances', cur.id, { leftInning: inning });
    create('pitchingAppearances', {
      gameId,
      teamId,
      pitcherId,
      enteredInning: inning,
      order: (cur?.order ?? -1) + 1,
    });
  });
}

/** Pinch hitter / substitution: the new player takes the lineup spot. */
export function substitute(gameId: Id, teamId: Id, spot: number, playerId: Id) {
  const lineup = currentLineup(getTable('lineupSlots'), gameId, teamId);
  const cur = lineup.get(spot);
  if (cur?.playerId === playerId) return;
  create('lineupSlots', {
    gameId,
    teamId,
    spot,
    playerId,
    enteredInning: getScoreboard(gameId).inning,
    replacesPlayerId: cur?.playerId,
    order: (cur?.order ?? -1) + 1,
  });
}

/** Has this spot had a substitution? (marks SUB on the sheet) */
export function spotWasSubbed(gameId: Id, teamId: Id, spot: number): boolean {
  return getTable('lineupSlots').some(
    (s) => s.gameId === gameId && s.teamId === teamId && s.spot === spot && s.order > 0,
  );
}

// ---------------------------------------------------------------------------
// Ending a game
// ---------------------------------------------------------------------------

export const END_REASON_LABELS: Record<GameEndReason, string> = {
  complete: 'Game over (played out)',
  mercy: 'Mercy rule',
  rain: 'Rain / weather',
  darkness: 'Darkness',
  time_limit: 'Time limit',
  forfeit: 'Forfeit',
  other: 'Other',
};

/** Is the game past regulation (the scheduled innings have been played)? */
export function regulationComplete(game: Game, sb: Scoreboard): boolean {
  return sb.inning > game.inningsScheduled;
}

/** End the game (final), recording why and where it stopped. Nothing is deleted. */
export function endGame(game: Game, reason: GameEndReason, note?: string) {
  const sb = getScoreboard(game.id);
  update('games', game.id, {
    status: 'final',
    endReason: reason,
    endNote: note?.trim() || undefined,
    endedInning: sb.inning,
    endedHalf: sb.half,
  });
}

/** Undo an end of game so charting can continue. */
export function resumeGame(gameId: Id) {
  update('games', gameId, {
    status: 'in_progress',
    endReason: undefined,
    endNote: undefined,
    endedInning: undefined,
    endedHalf: undefined,
  });
}

/**
 * After a half inning ends, should we ask "Is the game over?"
 * True when a full inning at or past regulation just finished, or when the
 * top of the last (or an extra) inning finished with the home team ahead.
 */
export function shouldAskGameOver(game: Game, after: Scoreboard): boolean {
  const homeRuns = game.homeAway === 'home' ? after.ourRuns : after.theirRuns;
  const awayRuns = game.homeAway === 'home' ? after.theirRuns : after.ourRuns;
  if (after.half === 'top') return after.inning - 1 >= game.inningsScheduled;
  return after.inning >= game.inningsScheduled && homeRuns > awayRuns;
}
