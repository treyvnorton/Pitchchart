/**
 * Choosing an opponent for a game. Saved opponents come first, most recently
 * played at the top, so a rematch picks up the same team record: its saved
 * roster, last batting order and every stat against it.
 */
import type { Game, Id, LineupSlot, PitchingAppearance, Player, Scoreboard, Team } from '@/data/types';
import { isPlaceholder } from '@/features/roster/logic';
import { computeRecord, gameKey, type Record as WLRecord } from '@/features/schedule/logic';
import { lastOrder } from '@/features/schedule/lineupLogic';

export interface OpponentSummary {
  team: Team;
  players: number;
  games: number;
  record: WLRecord;
  /** Most recent game date (played or scheduled), if any. */
  lastDate?: string;
}

export function normName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function opponentSummaries(
  teams: Team[],
  games: Game[],
  players: Player[],
  scoreboards: Record<Id, Scoreboard>,
): OpponentSummary[] {
  const out = teams
    .filter((t) => !t.isOurs && !t.scrimmageOf)
    .map((team) => {
      const vs = games.filter((g) => g.opponentId === team.id);
      const last = vs.map(gameKey).sort().pop();
      return {
        team,
        players: players.filter((p) => p.teamId === team.id && p.active && !isPlaceholder(p)).length,
        games: vs.length,
        record: computeRecord(vs, (g) => {
          const sb = scoreboards[g.id];
          return sb ? { us: sb.ourRuns, them: sb.theirRuns } : undefined;
        }),
        lastDate: last?.slice(0, 10),
      };
    });
  // Recently played first, then never-played teams alphabetically.
  return out.sort((a, b) => {
    if (a.lastDate && b.lastDate) return b.lastDate.localeCompare(a.lastDate);
    if (a.lastDate) return -1;
    if (b.lastDate) return 1;
    return a.team.name.localeCompare(b.team.name);
  });
}

/** Filter by a typed query (name or short name). */
export function filterOpponents(list: OpponentSummary[], query: string): OpponentSummary[] {
  const q = normName(query);
  if (!q) return list;
  return list.filter((o) => normName(o.team.name).includes(q) || normName(o.team.shortName).includes(q));
}

/** A saved opponent with exactly this name (ignoring case and spacing). */
export function exactOpponent(list: OpponentSummary[], name: string): OpponentSummary | undefined {
  const q = normName(name);
  return q ? list.find((o) => normName(o.team.name) === q) : undefined;
}

/**
 * Lineups to start a quick game with: each team's batting order and starting
 * pitcher from the last game it played, limited to active players. Spots with
 * no known player are left out (createGame fills them with placeholders).
 */
export function quickStartLineups(
  games: Game[],
  slots: LineupSlot[],
  apps: PitchingAppearance[],
  players: Player[],
  teamId: Id,
  date: string,
): { lineup?: Id[]; pitcherId?: Id } {
  const allowed = new Set(players.filter((p) => p.teamId === teamId && p.active && !isPlaceholder(p)).map((p) => p.id));
  const probe = { id: '__new__', date } as Game;
  const last = lastOrder(games, slots, apps, teamId, probe, allowed);
  if (!last) return {};
  const ids = last.spots.slice(0, 9).map((s) => s.playerId);
  return {
    lineup: ids.some(Boolean) ? (ids as Id[]) : undefined,
    pitcherId: last.pitcherId,
  };
}
