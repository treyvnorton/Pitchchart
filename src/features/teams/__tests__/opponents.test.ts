import { ensureOurTeam, setScoreboard, defaultScoreboard } from '@/data/repo';
import { getRecord, getSettings, getTable, resetStore } from '@/data/store';
import { currentLineup } from '@/data/repo';
import { QuickStartSheet, quickStartVs } from '@/features/schedule/QuickStartSheet';
import { saveStartingLineup } from '@/features/schedule/lineupActions';
import { emptyLineup } from '@/features/schedule/lineupLogic';
import { resolveChoice } from '@/features/teams/OpponentChooser';
import { addPlayer, createOpponent, scheduleGame, setGameStatus } from '@/features/teams/actions';
import { exactOpponent, filterOpponents, opponentSummaries } from '@/features/teams/opponentLogic';

beforeEach(() => resetStore(null));
void QuickStartSheet;

const summaries = () =>
  opponentSummaries(getTable('teams'), getTable('games'), getTable('players'), getSettings().scoreboards);

describe('choosing a prior opponent', () => {
  it('lists recently played opponents first with saved player counts', () => {
    ensureOurTeam();
    const a = createOpponent({ name: 'Alpha' });
    const b = createOpponent({ name: 'Bravo' });
    const c = createOpponent({ name: 'Charlie' });
    addPlayer(b.id, { firstName: 'X', lastName: 'Y', positions: [] }, null);
    scheduleGame({ opponentId: a.id, date: '2027-03-01', homeAway: 'home' });
    scheduleGame({ opponentId: b.id, date: '2027-04-01', homeAway: 'home' });
    const list = summaries();
    expect(list.map((o) => o.team.name)).toEqual(['Bravo', 'Alpha', 'Charlie']);
    expect(list[0].players).toBe(1);
    expect(filterOpponents(list, 'char').map((o) => o.team.id)).toEqual([c.id]);
  });

  it('a typed name matching a saved opponent reuses that team', () => {
    ensureOurTeam();
    const a = createOpponent({ name: 'Central High' });
    const list = summaries();
    expect(exactOpponent(list, '  central   high ')?.team.id).toBe(a.id);
    expect(resolveChoice(list, 'central high')).toEqual({ opponentId: a.id });
    expect(resolveChoice(list, 'North Ridge')).toEqual({ newName: 'North Ridge' });
    expect(resolveChoice(list, '')).toEqual({});
  });

  it('quick start vs a prior opponent loads their last order and keeps one team record', () => {
    const us = ensureOurTeam();
    const opp = createOpponent({ name: 'Rival' });
    const hitters = Array.from({ length: 9 }, (_, i) =>
      addPlayer(opp.id, { firstName: 'H', lastName: `${i + 1}`, number: String(i + 1), positions: [] }, null),
    );
    const g1 = scheduleGame({ opponentId: opp.id, date: '2027-03-01', homeAway: 'home' });
    const d = emptyLineup();
    d.spots = d.spots.map((s, i) => ({ ...s, playerId: hitters[i].id }));
    d.pitcherId = hitters[0].id;
    saveStartingLineup(g1.id, opp.id, d);
    saveStartingLineup(g1.id, us.id, emptyLineup());
    setScoreboard({ ...defaultScoreboard(g1.id), ourRuns: 4, theirRuns: 2 });
    setGameStatus(g1.id, 'final');

    const g2 = quickStartVs({ opponentId: opp.id });
    expect(g2.opponentId).toBe(opp.id);
    expect(getTable('teams').filter((t) => !t.isOurs)).toHaveLength(1);
    const lineup = currentLineup(getTable('lineupSlots'), g2.id, opp.id);
    expect([...lineup.values()].sort((a, b) => a.spot - b.spot).map((s) => s.playerId)).toEqual(hitters.map((h) => h.id));
    const sp = getTable('pitchingAppearances').find((a) => a.gameId === g2.id && a.teamId === opp.id);
    expect(sp?.pitcherId).toBe(hitters[0].id);
    expect(summaries()[0].record.w).toBe(1);
  });

  it('quick start with a new name creates the opponent once', () => {
    ensureOurTeam();
    const g = quickStartVs({ newName: 'Brand New' });
    expect(getRecord('teams', g.opponentId)?.name).toBe('Brand New');
  });
});
