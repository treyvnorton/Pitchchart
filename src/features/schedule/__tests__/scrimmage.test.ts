import { create, ensureOurTeam, isOpponentTeam, rosterTeamId } from '@/data/repo';
import { getRecord, getTable, resetStore } from '@/data/store';
import type { Game, Id, PitchResult, Player } from '@/data/types';
import { saveStartingLineup } from '@/features/schedule/lineupActions';
import { emptyLineup, lastOrder } from '@/features/schedule/lineupLogic';
import { computeRecord, matchupTitle, streak } from '@/features/schedule/logic';
import { opponentSummaries } from '@/features/teams/opponentLogic';
import { addPlayer, createOpponent, scheduleGame, updateGame } from '@/features/teams/actions';
import { derive } from '@/stats/derive';
import { hitterRows, pitcherRows, teamBattingRows, teamPitchingRows } from '@/stats/reports';

beforeEach(() => resetStore(null));

const P = (lastName: string) => ({ firstName: 'A', lastName, positions: [] });

/** One PA with one pitch, written straight to the store. */
function chartPA(game: Game, battingTeamId: Id, fieldingTeamId: Id, batter: Player, pitcher: Player, result: 'HR' | 'K') {
  const pa = create('plateAppearances', {
    gameId: game.id, battingTeamId, fieldingTeamId, inning: 1, half: 'top', batterId: batter.id,
    pitcherId: pitcher.id, spot: 1, column: 1, result,
  });
  const res: PitchResult = result === 'HR' ? 'X' : 'S';
  create('pitches', {
    gameId: game.id, plateAppearanceId: pa.id, pitcherId: pitcher.id, batterId: batter.id, battingTeamId,
    fieldingTeamId, number: 1, ballsBefore: 0, strikesBefore: 0, type: 'FB', result: res, spot: 1,
    situation: { inning: 1, half: 'top', ourRuns: 0, theirRuns: 0, outs: 0, on1: false, on2: false, on3: false },
  });
}

const dataset = () => ({
  teams: getTable('teams'), seasons: getTable('seasons'), players: getTable('players'), games: getTable('games'),
  plateAppearances: getTable('plateAppearances'), pitches: getTable('pitches'),
});

describe('scrimmages', () => {
  it('uses a hidden second squad that is never listed as an opponent', () => {
    const us = ensureOurTeam();
    const g1 = scheduleGame({ opponentId: '', gameType: 'scrimmage', date: '2027-02-01', homeAway: 'home' });
    const g2 = scheduleGame({ opponentId: '', gameType: 'scrimmage', date: '2027-02-02', homeAway: 'home' });
    expect(g1.gameType).toBe('scrimmage');
    expect(g1.opponentId).toBe(g2.opponentId);
    const squad = getRecord('teams', g1.opponentId)!;
    expect(squad.scrimmageOf).toBe(us.id);
    expect(isOpponentTeam(squad)).toBe(false);
    expect(rosterTeamId(g1, g1.opponentId)).toBe(us.id);
    expect(opponentSummaries(getTable('teams'), getTable('games'), [], {})).toHaveLength(0);
    // Editing can't move a scrimmage onto a real opponent.
    const opp = createOpponent({ name: 'Tigers' });
    updateGame(g1.id, { opponentId: opp.id, gameType: 'game' });
    expect(getRecord('games', g1.id)!.opponentId).toBe(squad.id);
    expect(getRecord('games', g1.id)!.gameType).toBe('scrimmage');
  });

  it('leaves scrimmages out of the record and streak', () => {
    const games = [
      { id: 'a', date: '2027-03-01', status: 'final', opponentId: 'x', homeAway: 'home' },
      { id: 'b', date: '2027-03-02', status: 'final', opponentId: 'sq', homeAway: 'home', gameType: 'scrimmage' },
    ];
    const score = (g: { id: string }) => (g.id === 'a' ? { us: 5, them: 1 } : { us: 0, them: 3 });
    const r = computeRecord(games, score);
    expect([r.w, r.l, r.played]).toEqual([1, 0, 1]);
    expect(streak(games, score)).toBe('W1');
    expect(matchupTitle(games[1])).toBe('Scrimmage');
    expect(matchupTitle(games[0], 'Tigers')).toBe('vs Tigers');
  });

  it('puts placeholders for the second squad on our roster', () => {
    const us = ensureOurTeam();
    const g = scheduleGame({ opponentId: '', gameType: 'scrimmage', date: '2027-02-01', homeAway: 'home' });
    saveStartingLineup(g.id, g.opponentId, emptyLineup());
    const slots = getTable('lineupSlots').filter((s) => s.teamId === g.opponentId);
    expect(slots.length).toBeGreaterThan(0);
    for (const s of slots) expect(getRecord('players', s.playerId)!.teamId).toBe(us.id);
  });

  it('only seeds lineups from the same kind of game', () => {
    const us = ensureOurTeam();
    const opp = createOpponent({ name: 'Tigers' });
    const a = addPlayer(us.id, P('Ace'), null);
    const real = scheduleGame({ opponentId: opp.id, date: '2027-03-01', homeAway: 'home' });
    saveStartingLineup(real.id, us.id, { spots: [{ spot: 1, playerId: a.id }], pitcherId: a.id });
    const scrim = scheduleGame({ opponentId: '', gameType: 'scrimmage', date: '2027-03-02', homeAway: 'home' });
    const next = scheduleGame({ opponentId: opp.id, date: '2027-03-03', homeAway: 'home' });
    const all = () => [getTable('games'), getTable('lineupSlots'), getTable('pitchingAppearances')] as const;
    expect(lastOrder(...all(), us.id, scrim, new Set([a.id]))).toBeUndefined();
    expect(lastOrder(...all(), us.id, next, new Set([a.id]))?.spots[0].playerId).toBe(a.id);
  });

  it('counts both squads in player and team stats, filterable by game type', () => {
    const us = ensureOurTeam();
    const opp = createOpponent({ name: 'Tigers' });
    const hitter = addPlayer(us.id, P('Hitter'), null);
    const ace = addPlayer(us.id, P('Ace'), null);
    const theirP = addPlayer(opp.id, P('Lefty'), null);
    const real = scheduleGame({ opponentId: opp.id, date: '2027-03-01', homeAway: 'away' });
    const scrim = scheduleGame({ opponentId: '', gameType: 'scrimmage', date: '2027-02-01', homeAway: 'home' });
    chartPA(real, us.id, opp.id, hitter, theirP, 'K');
    // Scrimmage: hitter bats for the second squad against our ace.
    chartPA(scrim, scrim.opponentId, us.id, hitter, ace, 'HR');

    const d = derive(dataset());
    expect(hitterRows(d, hitter.id, {}).pas).toHaveLength(2);
    expect(hitterRows(d, hitter.id, { gameType: 'game' }).pas.map((r) => r.result)).toEqual(['K']);
    expect(hitterRows(d, hitter.id, { gameType: 'scrimmage' }).pas.map((r) => r.result)).toEqual(['HR']);
    expect(pitcherRows(d, ace.id, {}).pas).toHaveLength(1);
    expect(pitcherRows(d, ace.id, { gameType: 'game' }).pas).toHaveLength(0);

    // Team totals: the second squad's at-bat counts for our team, on both sides of the ball.
    expect(teamBattingRows(d, us.id, {}).pas).toHaveLength(2);
    expect(teamBattingRows(d, us.id, { gameType: 'game' }).pas).toHaveLength(1);
    expect(teamPitchingRows(d, us.id, {}).pas).toHaveLength(1);
    // The opponent's numbers never include our scrimmage.
    expect(teamPitchingRows(d, opp.id, {}).pas).toHaveLength(1);
  });
});
