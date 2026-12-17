/**
 * Game creation helpers. The full pre-game setup screen (lineups from the
 * roster, opponent's saved order) comes with rosters; quickCreateGame makes a
 * game with placeholder lineups so the chart can be used right away.
 */
import { create, ensureOurTeam, getScoreboard, setScoreboard, todayDate } from '@/data/repo';
import { getRecord, getSettings, getTable, transact } from '@/data/store';
import type { Game, HomeAway, Id, Player } from '@/data/types';

export interface NewGameInput {
  opponentId?: Id;
  opponentName?: string;
  date?: string;
  homeAway?: HomeAway;
  location?: string;
  inningsScheduled?: number;
  seasonId?: Id;
  /** Player ids for spots 1..n; missing spots get placeholder players. */
  ourLineup?: Id[];
  theirLineup?: Id[];
  ourStartingPitcherId?: Id;
  theirStartingPitcherId?: Id;
}

function placeholderPlayer(teamId: Id, label: string, extra: Partial<Player> = {}): Player {
  return create('players', {
    teamId,
    firstName: '',
    lastName: label,
    positions: [],
    active: true,
    ...extra,
  });
}

export function createGame(input: NewGameInput = {}): Game {
  return transact(() => {
    const us = ensureOurTeam();
    let opponentId = input.opponentId;
    if (!opponentId) {
      const name = input.opponentName?.trim() || 'Opponent';
      const existing = getTable('teams').find((t) => !t.isOurs && t.name === name);
      opponentId =
        existing?.id ??
        create('teams', { name, shortName: name.slice(0, 3).toUpperCase(), isOurs: false }).id;
    }
    const seasonId = input.seasonId ?? getSettings().activeSeasonId;
    const season = getRecord('seasons', seasonId);
    const game = create('games', {
      teamId: us.id,
      opponentId,
      seasonId,
      date: input.date ?? todayDate(),
      homeAway: input.homeAway ?? 'home',
      location: input.location,
      // Innings per game come from the season setting unless given.
      inningsScheduled: input.inningsScheduled ?? season?.inningsPerGame ?? 7,
      status: 'in_progress',
    });
    const lineups: [Id, Id[] | undefined][] = [
      [us.id, input.ourLineup],
      [opponentId, input.theirLineup],
    ];
    for (const [teamId, ids] of lineups) {
      for (let spot = 1; spot <= 9; spot++) {
        const playerId = ids?.[spot - 1] ?? placeholderPlayer(teamId, `Batter ${spot}`).id;
        create('lineupSlots', { gameId: game.id, teamId, spot, playerId, order: 0 });
      }
    }
    const pitchers: [Id, Id | undefined][] = [
      [us.id, input.ourStartingPitcherId],
      [opponentId, input.theirStartingPitcherId],
    ];
    for (const [teamId, pid] of pitchers) {
      const pitcherId = pid ?? placeholderPlayer(teamId, 'Pitcher', { positions: ['P'] }).id;
      create('pitchingAppearances', { gameId: game.id, teamId, pitcherId, enteredInning: 1, order: 0 });
    }
    setScoreboard(getScoreboard(game.id));
    return game;
  });
}

export function quickCreateGame(): Game {
  return createGame({});
}
