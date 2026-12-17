import { getRecord, getTable, resetStore } from '@/data/store';
import { getScoreboard } from '@/data/repo';
import type { Game, PitchResult } from '@/data/types';
import { createGame } from '../setup';
import {
  advanceHalfInning,
  changePitcher,
  endGame,
  resumeGame,
  shouldAskGameOver,
  countAfter,
  editPitch,
  findPA,
  nextSquare,
  pitchesOf,
  prevSquare,
  recordPitch,
  setBattedBall,
  setOtherOutcome,
  setOutcome,
  tapOut,
  undoLast,
  upNextSquare,
  updateScoreboard,
  type SquareKey,
} from '../engine';
import { create } from '@/data/repo';

let game: Game;
let key: SquareKey;

function throwPitches(results: PitchResult[], k: SquareKey = key) {
  for (const r of results) recordPitch(game, k, { type: 'FB', result: r });
}

beforeEach(() => {
  resetStore();
  game = createGame({ opponentName: 'Tigers', homeAway: 'home' });
  // We're home, so the opponent bats in the top half.
  key = { battingTeamId: game.opponentId, spot: 1, column: 1 };
});

describe('count', () => {
  it('fouls with two strikes do not add a strike', () => {
    expect(countAfter([{ result: 'C' }, { result: 'S' }, { result: 'F' }, { result: 'F' }])).toEqual({
      balls: 0,
      strikes: 2,
    });
  });
});

describe('recordPitch', () => {
  it('saves count, pitcher and scoreboard copy on each pitch', () => {
    updateScoreboard(game.id, { outs: 1, on2: true, theirRuns: 2 });
    throwPitches(['B', 'C']);
    const pa = findPA(game.id, key)!;
    const ps = pitchesOf(pa.id);
    expect(ps).toHaveLength(2);
    expect(ps[1].ballsBefore).toBe(1);
    expect(ps[1].strikesBefore).toBe(0);
    expect(ps[1].situation).toMatchObject({ inning: 1, half: 'top', outs: 1, on2: true, theirRuns: 2 });
    expect(ps[0].pitcherId).toBeTruthy();
    expect(pa.inning).toBe(1);
    expect(pa.batterId).toBeTruthy();
  });

  it('ball four ends the at-bat as BB', () => {
    throwPitches(['B', 'B', 'S', 'B', 'B']);
    const pa = findPA(game.id, key)!;
    expect(pa.result).toBe('BB');
    expect([pa.endBalls, pa.endStrikes]).toEqual([4, 1]);
    // No more pitches once closed.
    expect(recordPitch(game, key, { type: 'FB', result: 'B' })).toBeUndefined();
  });

  it('strike three swinging is K, looking is KL', () => {
    throwPitches(['S', 'F', 'F', 'S']);
    expect(findPA(game.id, key)!.result).toBe('K');
    const k2 = { ...key, spot: 2 };
    throwPitches(['C', 'C', 'C'], k2);
    expect(findPA(game.id, k2)!.result).toBe('KL');
  });

  it('hit by pitch ends the at-bat', () => {
    throwPitches(['B', 'HB']);
    expect(findPA(game.id, key)!).toMatchObject({ result: 'HBP', endBalls: 1, endStrikes: 0 });
  });

  it('retapping the last ball can add hit by pitch', () => {
    throwPitches(['B']);
    const p = pitchesOf(findPA(game.id, key)!.id)[0];
    editPitch(game, p.id, { hbp: true });
    expect(getRecord('pitches', p.id)!.result).toBe('HB');
    expect(findPA(game.id, key)!.result).toBe('HBP');
    editPitch(game, p.id, { hbp: false });
    expect(findPA(game.id, key)!.result).toBeUndefined();
  });

  it('ball in play waits for the outcome, then closes', () => {
    throwPitches(['B', 'X']);
    const pa = findPA(game.id, key)!;
    expect(pa.result).toBeUndefined();
    expect(recordPitch(game, key, { type: 'FB', result: 'B' })).toBeUndefined();
    setBattedBall(pa.id, 'fly', { x: 0.1, y: 0.8 });
    setOutcome(game, pa.id, 'FO', 'F8');
    const done = findPA(game.id, key)!;
    expect(done).toMatchObject({ result: 'FO', notation: 'F8', battedBallType: 'fly', endBalls: 1, endStrikes: 0 });
  });
});

describe('undo', () => {
  it('removes result, then line, then pitches', () => {
    throwPitches(['C', 'X']);
    const pa = findPA(game.id, key)!;
    setBattedBall(pa.id, 'ground', { x: -0.2, y: 0.4 });
    setOutcome(game, pa.id, 'GO', '6-3');
    expect(undoLast(game, key)).toBe('result');
    expect(undoLast(game, key)).toBe('line');
    expect(findPA(game.id, key)!.hitLocation).toBeUndefined();
    expect(undoLast(game, key)).toBe('pitch');
    expect(undoLast(game, key)).toBe('pitch');
    expect(findPA(game.id, key)).toBeUndefined();
  });

  it('undoing ball four reopens the at-bat', () => {
    throwPitches(['B', 'B', 'B', 'B']);
    undoLast(game, key);
    expect(findPA(game.id, key)!.result).toBeUndefined();
  });
});

describe('pitching change', () => {
  it('splits an at-bat and credits the result to the finishing pitcher', () => {
    throwPitches(['B', 'B']);
    const p2 = create('players', { teamId: game.teamId, firstName: 'New', lastName: 'Arm', positions: ['P'], active: true });
    changePitcher(game.id, game.teamId, p2.id);
    throwPitches(['B', 'B']);
    const pa = findPA(game.id, key)!;
    const ps = pitchesOf(pa.id);
    expect(ps[0].pitcherId).not.toBe(p2.id);
    expect(ps[3].pitcherId).toBe(p2.id);
    expect(pa.result).toBe('BB');
    expect(pa.pitcherId).toBe(p2.id);
  });
});

describe('navigation', () => {
  it('next square goes down a row, then wraps to the next column', () => {
    expect(nextSquare(game.id, key)).toEqual({ ...key, spot: 2 });
    expect(nextSquare(game.id, { ...key, spot: 9 })).toEqual({ ...key, spot: 1, column: 2 });
    expect(prevSquare({ ...key, spot: 1, column: 2 })).toEqual({ ...key, spot: 9, column: 1 });
  });

  it('third out on the bases keeps the same batter for next inning', () => {
    throwPitches(['B']);
    setOtherOutcome(game, key, 'OUT_ON_BASES');
    expect(nextSquare(game.id, key)).toEqual({ ...key, column: 2 });
    expect(upNextSquare(game.id, key.battingTeamId)).toEqual({ ...key, column: 2 });
  });

  it('up next skips columns already used by that spot', () => {
    throwPitches(['X'], { ...key, spot: 2, column: 1 });
    setOutcome(game, findPA(game.id, { ...key, spot: 2 })!.id, '1B');
    expect(nextSquare(game.id, key)).toEqual({ ...key, spot: 2, column: 2 });
  });
});

describe('scoreboard', () => {
  it('third out flips the half inning and clears outs and bases', () => {
    updateScoreboard(game.id, { outs: 2, on1: true, ourRuns: 1 });
    expect(tapOut(game.id, 3)).toBe(true);
    expect(getScoreboard(game.id)).toMatchObject({ inning: 1, half: 'bottom', outs: 0, on1: false, ourRuns: 1 });
    advanceHalfInning(game.id);
    expect(getScoreboard(game.id)).toMatchObject({ inning: 2, half: 'top' });
  });

  it('tapping the current out dot steps back', () => {
    tapOut(game.id, 1);
    tapOut(game.id, 2);
    expect(getScoreboard(game.id).outs).toBe(2);
    tapOut(game.id, 2);
    expect(getScoreboard(game.id).outs).toBe(1);
  });

  it('stores data in tables', () => {
    throwPitches(['B']);
    expect(getTable('pitches')).toHaveLength(1);
  });
});

describe('ending the game', () => {
  it('asks after the last scheduled inning, or when the home team leads after the top', () => {
    // 7-inning game, we are home.
    const base = { gameId: game.id, ourRuns: 0, theirRuns: 0, outs: 0, on1: false, on2: false, on3: false };
    expect(shouldAskGameOver(game, { ...base, inning: 7, half: 'top' })).toBe(false);
    expect(shouldAskGameOver(game, { ...base, inning: 8, half: 'top' })).toBe(true);
    expect(shouldAskGameOver(game, { ...base, inning: 7, half: 'bottom', ourRuns: 3, theirRuns: 1 })).toBe(true);
    expect(shouldAskGameOver(game, { ...base, inning: 7, half: 'bottom', ourRuns: 1, theirRuns: 3 })).toBe(false);
    expect(shouldAskGameOver(game, { ...base, inning: 5, half: 'bottom', ourRuns: 12, theirRuns: 0 })).toBe(false);
  });

  it('ends early with a reason and can resume', () => {
    updateScoreboard(game.id, { inning: 5, half: 'bottom' });
    endGame(game, 'mercy', '10-run rule');
    expect(getRecord('games', game.id)).toMatchObject({ status: 'final', endReason: 'mercy', endNote: '10-run rule', endedInning: 5, endedHalf: 'bottom' });
    resumeGame(game.id);
    expect(getRecord('games', game.id)!.status).toBe('in_progress');
    expect(getRecord('games', game.id)!.endReason).toBeUndefined();
  });

  it('takes innings per game from the active season', () => {
    const s = create('seasons', { name: 'Spring', teamId: game.teamId, isActive: true, inningsPerGame: 9 });
    const g = createGame({ seasonId: s.id });
    expect(g.inningsScheduled).toBe(9);
  });
});
