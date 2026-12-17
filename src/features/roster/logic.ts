/**
 * Pure roster logic: who is on a team in a season, carrying a roster into a
 * new season, and spotting likely duplicates when an opponent player is added.
 */
import { compareJersey } from '@/features/common/format';
import type { Id, Player, RosterEntry } from '@/data/types';

export interface RosterRow {
  player: Player;
  /** Number for the season being viewed, falling back to the player's default number. */
  number: string;
  /** The season roster entry, when viewing one season. */
  entry?: RosterEntry;
}

export function sortRows(rows: RosterRow[]): RosterRow[] {
  return [...rows].sort(
    (a, b) =>
      compareJersey(a.number, b.number) ||
      a.player.lastName.localeCompare(b.player.lastName) ||
      a.player.firstName.localeCompare(b.player.firstName),
  );
}

/** Placeholder players made by quick-start games ("Batter 3", "Pitcher") have no first name. */
export function isPlaceholder(p: Player): boolean {
  return !p.firstName && /^(Batter \d+|Pitcher)$/.test(p.lastName);
}

/**
 * Players to show for a team. With a season, only that season's roster
 * entries (with that season's number); with no season ("All seasons"),
 * every player who has ever been on the team.
 */
export function rosterRows(
  players: Player[],
  entries: RosterEntry[],
  teamId: Id,
  seasonId: Id | null | undefined,
  opts: { includeInactive?: boolean; includePlaceholders?: boolean } = {},
): RosterRow[] {
  const teamPlayers = players.filter(
    (p) =>
      p.teamId === teamId &&
      (opts.includeInactive || p.active) &&
      (opts.includePlaceholders || !isPlaceholder(p)),
  );
  if (!seasonId) {
    return sortRows(teamPlayers.map((p) => ({ player: p, number: p.number ?? '' })));
  }
  const bySeason = new Map<Id, RosterEntry>();
  for (const e of entries) if (e.teamId === teamId && e.seasonId === seasonId) bySeason.set(e.playerId, e);
  return sortRows(
    teamPlayers
      .filter((p) => bySeason.has(p.id))
      .map((p) => {
        const entry = bySeason.get(p.id)!;
        return { player: p, entry, number: entry.number ?? p.number ?? '' };
      }),
  );
}

/** The roster entry ids each player has, for "seasons on roster" labels. */
export function seasonsForPlayer(entries: RosterEntry[], playerId: Id): Id[] {
  return entries.filter((e) => e.playerId === playerId).map((e) => e.seasonId);
}

export interface NewEntry {
  teamId: Id;
  seasonId: Id;
  playerId: Id;
  number?: string;
}

/**
 * Roster entries to create when starting a new season: every active player
 * on the source season's roster (or, with no source season, every active
 * player on the team) keeps their record and their number.
 */
export function carryForwardEntries(
  players: Player[],
  entries: RosterEntry[],
  teamId: Id,
  fromSeasonId: Id | null | undefined,
  toSeasonId: Id,
): NewEntry[] {
  const already = new Set(
    entries.filter((e) => e.teamId === teamId && e.seasonId === toSeasonId).map((e) => e.playerId),
  );
  const source = new Map<Id, RosterEntry>();
  if (fromSeasonId)
    for (const e of entries) if (e.teamId === teamId && e.seasonId === fromSeasonId) source.set(e.playerId, e);
  return players
    .filter(
      (p) =>
        p.teamId === teamId &&
        p.active &&
        !isPlaceholder(p) &&
        !already.has(p.id) &&
        (!fromSeasonId || source.has(p.id)),
    )
    .map((p) => ({
      teamId,
      seasonId: toSeasonId,
      playerId: p.id,
      number: source.get(p.id)?.number ?? p.number,
    }));
}

function norm(s: string) {
  return s.trim().toLowerCase().replace(/[^a-z]/g, '');
}

/**
 * Possible existing players for a new entry on the same team: same last
 * name, or same number with a matching first initial. Used to warn before
 * creating a duplicate, e.g. when an opponent's number changed between games.
 */
export function possibleMatches(
  players: Player[],
  teamId: Id,
  draft: { firstName: string; lastName: string; number?: string },
  excludeId?: Id,
): Player[] {
  const last = norm(draft.lastName);
  const firstI = norm(draft.firstName).slice(0, 1);
  const num = draft.number?.trim() ?? '';
  return players.filter((p) => {
    if (p.teamId !== teamId || p.id === excludeId || isPlaceholder(p)) return false;
    const sameLast = last.length > 0 && norm(p.lastName) === last;
    const sameNum = num.length > 0 && p.number === num && (!firstI || norm(p.firstName).startsWith(firstI));
    return sameLast || sameNum;
  });
}

/** An active player on the same roster already wearing this number. */
export function numberConflict(rows: RosterRow[], number: string | undefined, excludeId?: Id): Player | undefined {
  const n = number?.trim();
  if (!n) return undefined;
  return rows.find((r) => r.number === n && r.player.id !== excludeId && r.player.active)?.player;
}
