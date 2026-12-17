import { ensureOurTeam } from '@/data/repo';
import { getRecord, getSettings, resetStore } from '@/data/store';
import {
  addPlayer,
  completeSetup,
  createOpponent,
  createSeason,
  inningsForSeason,
  scheduleGame,
  setGameStatus,
  updateSeason,
} from '@/features/teams/actions';

beforeEach(() => resetStore(null));

describe('innings per game', () => {
  it('first-run setup names the team and creates an active season with innings', () => {
    const us = ensureOurTeam();
    addPlayer(us.id, { firstName: 'A', lastName: 'B', positions: [] }, null);
    const s = completeSetup({ teamName: 'Lincoln High', season: { name: 'Spring 2027', inningsPerGame: 7 } });
    expect(getRecord('teams', us.id)!.name).toBe('Lincoln High');
    expect(getRecord('teams', us.id)!.shortName).toBe('LH');
    expect(getSettings().setupDone).toBe(true);
    expect(getSettings().activeSeasonId).toBe(s.id);
    expect(s.inningsPerGame).toBe(7);
  });

  it('new games default to their season innings, else the active season, else 7', () => {
    ensureOurTeam();
    const opp = createOpponent({ name: 'Rival' });
    expect(inningsForSeason(undefined)).toBe(7);
    const youth = createSeason({ name: 'Summer', inningsPerGame: 6 });
    const college = createSeason({ name: 'Fall', inningsPerGame: 9 });
    const g1 = scheduleGame({ opponentId: opp.id, date: '2027-06-01', homeAway: 'home', seasonId: college.id });
    expect(g1.inningsScheduled).toBe(9);
    const g2 = scheduleGame({ opponentId: opp.id, date: '2027-06-01', homeAway: 'home' }); // active = youth
    expect(g2.seasonId).toBe(youth.id);
    expect(g2.inningsScheduled).toBe(6);
    const g3 = scheduleGame({ opponentId: opp.id, date: '2027-06-01', homeAway: 'home', inningsScheduled: 5 });
    expect(g3.inningsScheduled).toBe(5);
  });

  it('changing a season updates only its unstarted games that used the old value', () => {
    ensureOurTeam();
    const opp = createOpponent({ name: 'Rival' });
    const s = createSeason({ name: 'S', inningsPerGame: 7 });
    const sched = scheduleGame({ opponentId: opp.id, date: '2027-03-01', homeAway: 'home' });
    const custom = scheduleGame({ opponentId: opp.id, date: '2027-03-02', homeAway: 'home', inningsScheduled: 5 });
    const played = scheduleGame({ opponentId: opp.id, date: '2027-03-03', homeAway: 'home' });
    setGameStatus(played.id, 'final');
    updateSeason(s.id, { name: 'S', inningsPerGame: 6 });
    expect(getRecord('seasons', s.id)!.inningsPerGame).toBe(6);
    expect(getRecord('games', sched.id)!.inningsScheduled).toBe(6);
    expect(getRecord('games', custom.id)!.inningsScheduled).toBe(5);
    expect(getRecord('games', played.id)!.inningsScheduled).toBe(7);
  });
});
