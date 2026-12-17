import { create, ensureOurTeam, setScoreboard, defaultScoreboard } from '@/data/repo';
import { getRecord, getSettings, getTable, resetStore } from '@/data/store';
import type { Game } from '@/data/types';
import { normalizeTime, compareJersey, isISODate } from '@/features/common/format';
import { carryForwardEntries, possibleMatches, rosterRows } from '@/features/roster/logic';
import { lineupsLocked, saveStartingLineup } from '@/features/schedule/lineupActions';
import { emptyLineup, lastOrder } from '@/features/schedule/lineupLogic';
import { computeRecord, formatRecord, seasonForDate, splitSchedule, streak } from '@/features/schedule/logic';
import {
  addPlayer,
  addToSeason,
  canDeleteGame,
  createOpponent,
  createSeason,
  deleteGame,
  deleteOrDeactivatePlayer,
  scheduleGame,
  setActiveSeason,
  updatePlayer,
} from '@/features/teams/actions';

beforeEach(() => resetStore(null));

const P = (firstName: string, lastName: string, number?: string) => ({ firstName, lastName, number, positions: [] });

describe('seasons and rosters', () => {
  it('first season becomes active and picks up the whole active roster', () => {
    const us = ensureOurTeam();
    const a = addPlayer(us.id, P('Ann', 'Ace', '12'), null);
    const b = addPlayer(us.id, P('Bo', 'Bench', '7'), null);
    deleteOrDeactivatePlayer(b.id); // no games yet, so deleted
    const s1 = createSeason({ name: 'Spring 2027' }, { copyFromSeasonId: 'all' });
    expect(getSettings().activeSeasonId).toBe(s1.id);
    expect(getRecord('seasons', s1.id)!.isActive).toBe(true);
    const rows = rosterRows(getTable('players'), getTable('rosterEntries'), us.id, s1.id);
    expect(rows.map((r) => r.player.id)).toEqual([a.id]);
    expect(getRecord('players', b.id)).toBeUndefined();
  });

  it('new season carries players forward with season numbers and keeps one player record', () => {
    const us = ensureOurTeam();
    const s1 = createSeason({ name: 'Spring 2027' });
    const a = addPlayer(us.id, P('Ann', 'Ace', '12')); // goes to active season s1
    const c = addPlayer(us.id, P('Cy', 'Catcher', '2'));
    updatePlayer(c.id, { ...P('Cy', 'Catcher', '22') }, s1.id); // number change this season
    const s2 = createSeason({ name: 'Spring 2028' }, { copyFromSeasonId: s1.id, makeActive: true });
    expect(getSettings().activeSeasonId).toBe(s2.id);
    expect(getRecord('seasons', s1.id)!.isActive).toBe(false);
    const rows = rosterRows(getTable('players'), getTable('rosterEntries'), us.id, s2.id);
    expect(rows.map((r) => [r.player.id, r.number])).toEqual([
      [a.id, '12'],
      [c.id, '22'],
    ]);
    expect(getTable('players').filter((p) => p.teamId === us.id)).toHaveLength(2);
  });

  it('carryForwardEntries skips inactive players and existing entries', () => {
    const us = ensureOurTeam();
    const s1 = createSeason({ name: 'A' });
    const a = addPlayer(us.id, P('A', 'One', '1'));
    const b = addPlayer(us.id, P('B', 'Two', '2'));
    const s2 = createSeason({ name: 'B' }, { copyFromSeasonId: null });
    addToSeason(a.id, s2.id);
    updatePlayer(b.id, P('B', 'Two', '2'));
    const players = getTable('players').map((p) => (p.id === b.id ? { ...p, active: false } : p));
    expect(carryForwardEntries(players, getTable('rosterEntries'), us.id, s1.id, s2.id)).toEqual([]);
  });

  it('possibleMatches flags same last name or same number', () => {
    const opp = createOpponent({ name: 'Central High' });
    const x = addPlayer(opp.id, P('Sam', 'Smith', '9'), null);
    expect(possibleMatches(getTable('players'), opp.id, { firstName: '', lastName: 'smith' })).toEqual([
      getRecord('players', x.id),
    ]);
    expect(possibleMatches(getTable('players'), opp.id, { firstName: 'S', lastName: 'Jones', number: '9' })).toHaveLength(1);
    expect(possibleMatches(getTable('players'), opp.id, { firstName: 'T', lastName: 'Jones', number: '9' })).toHaveLength(0);
  });

  it('players with game data are deactivated, not deleted', () => {
    const us = ensureOurTeam();
    const opp = createOpponent({ name: 'Rival' });
    const p = addPlayer(us.id, P('Ann', 'Ace', '12'), null);
    const g = scheduleGame({ opponentId: opp.id, date: '2027-03-01', homeAway: 'home', inningsScheduled: 7 });
    create('lineupSlots', { gameId: g.id, teamId: us.id, spot: 1, playerId: p.id, order: 0 });
    expect(deleteOrDeactivatePlayer(p.id)).toBe('deactivated');
    expect(getRecord('players', p.id)!.active).toBe(false);
  });
});

describe('schedule logic', () => {
  const g = (id: string, date: string, status: Game['status']): Game =>
    ({ id, date, status, opponentId: 'o', teamId: 't', homeAway: 'home', inningsScheduled: 7 }) as Game;

  it('computes record and streak from final games only', () => {
    const games = [g('1', '2027-03-01', 'final'), g('2', '2027-03-03', 'final'), g('3', '2027-03-05', 'final'), g('4', '2027-03-07', 'scheduled')];
    const scores: Record<string, { us: number; them: number }> = {
      '1': { us: 1, them: 2 },
      '2': { us: 5, them: 2 },
      '3': { us: 3, them: 0 },
      '4': { us: 9, them: 0 },
    };
    const r = computeRecord(games, (x) => scores[x.id]);
    expect(formatRecord(r)).toBe('2-1');
    expect(r.runsFor).toBe(9);
    expect(streak(games, (x) => scores[x.id])).toBe('W2');
  });

  it('splits schedule into live, upcoming, needs result and results', () => {
    const s = splitSchedule(
      [g('a', '2027-03-01', 'final'), g('b', '2027-03-02', 'scheduled'), g('c', '2027-03-10', 'scheduled'), g('d', '2027-03-05', 'in_progress')],
      '2027-03-05',
    );
    expect(s.live.map((x) => x.id)).toEqual(['d']);
    expect(s.upcoming.map((x) => x.id)).toEqual(['c']);
    expect(s.needsResult.map((x) => x.id)).toEqual(['b']);
    expect(s.results.map((x) => x.id)).toEqual(['a']);
  });

  it('finds the season for a date', () => {
    const seasons = [
      { id: 'a', startDate: '2027-02-01', endDate: '2027-05-31' },
      { id: 'b', startDate: '2027-06-01', endDate: '2027-07-31' },
    ];
    expect(seasonForDate(seasons, '2027-06-15')?.id).toBe('b');
    expect(seasonForDate(seasons, '2027-09-01')?.id).toBe('b');
    expect(seasonForDate(seasons, '2026-01-01')).toBeUndefined();
  });
});

describe('games and lineups', () => {
  it('schedules into the active season and deletes only uncharted games', () => {
    ensureOurTeam();
    const s = createSeason({ name: 'S' });
    const opp = createOpponent({ name: 'Rival' });
    const game = scheduleGame({ opponentId: opp.id, date: '2027-03-01', homeAway: 'away', inningsScheduled: 7 });
    expect(game.seasonId).toBe(s.id);
    expect(game.status).toBe('scheduled');
    setScoreboard(defaultScoreboard(game.id));
    expect(canDeleteGame(game.id)).toBe(true);
    expect(deleteGame(game.id)).toBe(true);
    expect(getTable('games')).toHaveLength(0);
    expect(getSettings().scoreboards[game.id]).toBeUndefined();
  });

  it('saves lineups with placeholders and offers the last order against an opponent', () => {
    const us = ensureOurTeam();
    const opp = createOpponent({ name: 'Rival' });
    const hitters = Array.from({ length: 9 }, (_, i) => addPlayer(opp.id, P('X', `H${i + 1}`, String(i + 1)), null));
    const g1 = scheduleGame({ opponentId: opp.id, date: '2027-03-01', homeAway: 'home', inningsScheduled: 7 });
    const d = emptyLineup();
    d.spots = d.spots.map((s, i) => (i < 8 ? { ...s, playerId: hitters[i].id } : s));
    expect(saveStartingLineup(g1.id, opp.id, d)).toBe(true);
    expect(saveStartingLineup(g1.id, us.id, emptyLineup())).toBe(true);
    const slots = getTable('lineupSlots').filter((s) => s.gameId === g1.id && s.teamId === opp.id);
    expect(slots).toHaveLength(9);
    expect(getTable('pitchingAppearances').filter((a) => a.gameId === g1.id)).toHaveLength(2);

    const g2 = scheduleGame({ opponentId: opp.id, date: '2027-04-01', homeAway: 'away', inningsScheduled: 7 });
    const last = lastOrder(
      getTable('games'),
      getTable('lineupSlots'),
      getTable('pitchingAppearances'),
      opp.id,
      g2,
      new Set(hitters.map((h) => h.id)),
    )!;
    expect(last.spots.slice(0, 8).map((s) => s.playerId)).toEqual(hitters.slice(0, 8).map((h) => h.id));
    expect(last.spots[8].playerId).toBeUndefined(); // placeholder dropped

    create('plateAppearances', {
      gameId: g1.id, battingTeamId: opp.id, fieldingTeamId: us.id, inning: 1, half: 'top',
      batterId: hitters[0].id, spot: 1, column: 1,
    });
    expect(lineupsLocked(g1.id)).toBe(true);
    expect(saveStartingLineup(g1.id, opp.id, emptyLineup())).toBe(false);
  });

  it('setActiveSeason flips isActive flags', () => {
    ensureOurTeam();
    const a = createSeason({ name: 'A' });
    const b = createSeason({ name: 'B' });
    setActiveSeason(b.id);
    expect(getRecord('seasons', a.id)!.isActive).toBe(false);
    expect(getRecord('seasons', b.id)!.isActive).toBe(true);
  });
});

describe('format helpers', () => {
  it('parses times and dates', () => {
    expect(normalizeTime('4:30 pm')).toBe('16:30');
    expect(normalizeTime('12am')).toBe('00:00');
    expect(normalizeTime('16:05')).toBe('16:05');
    expect(normalizeTime('25:00')).toBeNull();
    expect(isISODate('2027-02-30')).toBe(false);
    expect(isISODate('2027-02-28')).toBe(true);
    expect(['10', '', '2', '00', '0'].sort(compareJersey)).toEqual(['00', '0', '2', '10', '']);
  });
});
