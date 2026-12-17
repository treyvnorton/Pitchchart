/** Writes for pre-game setup: starting lineups and starting pitchers. */
import { create, getScoreboard, rosterTeamId, setScoreboard, update } from '@/data/repo';
import { getRecord, getTable, remove, transact } from '@/data/store';
import type { Id } from '@/data/types';
import type { DraftLineup } from './lineupLogic';

function placeholder(teamId: Id, label: string, positions: ('P')[] = []) {
  // Same shape quick-start games use, so the chart treats them alike.
  return create('players', { teamId, firstName: '', lastName: label, positions, active: true }).id;
}

/** True once any at-bat has been charted: starting lineups are then locked (use subs in the chart). */
export function lineupsLocked(gameId: Id): boolean {
  return getTable('plateAppearances').some((pa) => pa.gameId === gameId);
}

/**
 * Replace a team's starting lineup and starting pitcher for a game. Empty
 * spots get placeholder batters so the sheet always has its rows. Only
 * allowed before anything is charted.
 */
export function saveStartingLineup(gameId: Id, teamId: Id, draft: DraftLineup): boolean {
  if (lineupsLocked(gameId)) return false;
  const game = getRecord('games', gameId);
  // Placeholders belong to whoever's roster fills this side (ours, in a scrimmage).
  const ownerId = game ? rosterTeamId(game, teamId) : teamId;
  transact(() => {
    remove(
      'lineupSlots',
      getTable('lineupSlots')
        .filter((s) => s.gameId === gameId && s.teamId === teamId)
        .map((s) => s.id),
    );
    for (const s of draft.spots) {
      create('lineupSlots', {
        gameId,
        teamId,
        spot: s.spot,
        playerId: s.playerId ?? placeholder(ownerId, `Batter ${s.spot}`),
        position: s.position,
        order: 0,
      });
    }
    const existing = getTable('pitchingAppearances').filter((a) => a.gameId === gameId && a.teamId === teamId);
    const pitcherId = draft.pitcherId ?? placeholder(ownerId, 'Pitcher', ['P']);
    const starter = existing.find((a) => a.order === 0);
    if (starter) update('pitchingAppearances', starter.id, { pitcherId });
    else create('pitchingAppearances', { gameId, teamId, pitcherId, enteredInning: 1, order: 0 });
  });
  return true;
}

/** Save both lineups and open the game for charting. */
export function startGame(gameId: Id) {
  const g = getRecord('games', gameId);
  if (!g) return;
  transact(() => {
    if (g.status === 'scheduled') update('games', gameId, { status: 'in_progress' });
    setScoreboard(getScoreboard(gameId));
  });
}
