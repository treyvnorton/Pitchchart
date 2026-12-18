/** Pure helpers for pre-game lineup setup. */
import type { Game, Id, LineupSlot, PitchingAppearance, Position } from '@/data/types';
import { gameKey } from './logic';

export interface DraftSpot {
  spot: number;
  playerId?: Id;
  position?: Position;
}

export interface DraftLineup {
  spots: DraftSpot[];
  pitcherId?: Id;
}

export function emptyLineup(n = 9): DraftLineup {
  return { spots: Array.from({ length: n }, (_, i) => ({ spot: i + 1 })) };
}

/** Starting lineup (order 0 slots) and starting pitcher a team used in a game. */
export function lineupFromGame(
  slots: LineupSlot[],
  apps: PitchingAppearance[],
  gameId: Id,
  teamId: Id,
): DraftLineup | undefined {
  const starters = slots
    .filter((s) => s.gameId === gameId && s.teamId === teamId && s.order === 0)
    .sort((a, b) => a.spot - b.spot);
  if (!starters.length) return undefined;
  const n = Math.max(9, ...starters.map((s) => s.spot));
  const draft = emptyLineup(n);
  for (const s of starters) draft.spots[s.spot - 1] = { spot: s.spot, playerId: s.playerId, position: s.position };
  const sp = apps.find((a) => a.gameId === gameId && a.teamId === teamId && a.order === 0);
  draft.pitcherId = sp?.pitcherId;
  return draft;
}

/**
 * The most recent other game (before this one, else any) in which this team
 * had a lineup. For an opponent that is the last time we played them.
 * Games only look back at games, and scrimmages at scrimmages, so a scrimmage's
 * split squads never seed a real game's order (or the other way round).
 */
export function lastGameWithLineup(
  games: Game[],
  slots: LineupSlot[],
  teamId: Id,
  current: Game,
): Game | undefined {
  const withLineup = new Set(slots.filter((s) => s.teamId === teamId).map((s) => s.gameId));
  const candidates = games
    .filter(
      (g) => g.id !== current.id && withLineup.has(g.id) && (g.gameType ?? 'game') === (current.gameType ?? 'game'),
    )
    .sort((a, b) => gameKey(b).localeCompare(gameKey(a)));
  const ck = gameKey(current);
  return candidates.find((g) => gameKey(g) <= ck) ?? candidates[0];
}

/**
 * Last order for a team, dropping players no longer allowed (inactive or not
 * on the roster being used).
 */
export function lastOrder(
  games: Game[],
  slots: LineupSlot[],
  apps: PitchingAppearance[],
  teamId: Id,
  current: Game,
  allowed: Set<Id>,
): DraftLineup | undefined {
  const g = lastGameWithLineup(games, slots, teamId, current);
  if (!g) return undefined;
  const d = lineupFromGame(slots, apps, g.id, teamId);
  if (!d) return undefined;
  return {
    spots: d.spots.map((s) => (s.playerId && allowed.has(s.playerId) ? s : { spot: s.spot, position: s.position })),
    pitcherId: d.pitcherId && allowed.has(d.pitcherId) ? d.pitcherId : undefined,
  };
}

/** Player ids used more than once in the batting order. */
export function duplicates(d: DraftLineup): Set<Id> {
  const seen = new Set<Id>();
  const dup = new Set<Id>();
  for (const s of d.spots) {
    if (!s.playerId) continue;
    if (seen.has(s.playerId)) dup.add(s.playerId);
    seen.add(s.playerId);
  }
  return dup;
}

export function filledCount(d: DraftLineup): number {
  return d.spots.filter((s) => s.playerId).length;
}
