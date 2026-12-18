/**
 * Record helpers on top of the store: create records with ids/timestamps,
 * and common lookups shared by every feature.
 */
import { getRecord, getSettings, getTable, upsert, updateSettings } from './store';
import type { BaseRecord, Game, Id, LineupSlot, Player, Scoreboard, TableName, Tables, Team } from './types';

let counter = 0;
export function newId(): Id {
  counter = (counter + 1) % 1679616;
  return (
    Date.now().toString(36) +
    counter.toString(36).padStart(4, '0') +
    Math.random().toString(36).slice(2, 8)
  );
}

export function nowIso() {
  return new Date().toISOString();
}

export function todayDate() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

type NewRecord<T extends BaseRecord> = Omit<T, 'id' | 'createdAt' | 'updatedAt'> & { id?: Id };

/** Create and store a record. Returns it. */
export function create<K extends TableName>(t: K, data: NewRecord<Tables[K]>): Tables[K] {
  const ts = nowIso();
  const rec = { ...data, id: data.id ?? newId(), createdAt: ts, updatedAt: ts } as Tables[K];
  upsert(t, rec);
  return rec;
}

/** Patch and store a record. */
export function update<K extends TableName>(t: K, id: Id, patch: Partial<Tables[K]>): Tables[K] | undefined {
  const cur = getRecord(t, id);
  if (!cur) return undefined;
  const next = { ...cur, ...patch, id, updatedAt: nowIso() } as Tables[K];
  upsert(t, next);
  return next;
}

// Teams -----------------------------------------------------------------------

/** Our team, created on first use. */
export function ensureOurTeam(): Team {
  const s = getSettings();
  const existing = getRecord('teams', s.ourTeamId) ?? getTable('teams').find((t) => t.isOurs);
  if (existing) {
    if (s.ourTeamId !== existing.id) updateSettings({ ourTeamId: existing.id });
    return existing;
  }
  const team = create('teams', { name: 'Our Team', shortName: 'US', isOurs: true });
  updateSettings({ ourTeamId: team.id });
  return team;
}

/** True for a team listed as an opponent (not ours, not a scrimmage squad). */
export function isOpponentTeam(t: Team): boolean {
  return !t.isOurs && !t.scrimmageOf;
}

/** The hidden second squad for our team's scrimmages, created on first use. */
export function ensureScrimmageSquad(ourTeam: Team): Team {
  const existing = getTable('teams').find((t) => t.scrimmageOf === ourTeam.id);
  if (existing) return existing;
  return create('teams', { name: 'Squad B', shortName: 'SQB', isOurs: false, scrimmageOf: ourTeam.id });
}

export function playerName(p: Player | undefined): string {
  if (!p) return '';
  return [p.firstName, p.lastName].filter(Boolean).join(' ');
}

export function playerShortName(p: Player | undefined): string {
  if (!p) return '';
  if (p.lastName && p.firstName) return `${p.firstName[0]}. ${p.lastName}`;
  return p.lastName || p.firstName;
}

// Games -----------------------------------------------------------------------

export function isScrimmage(game: Pick<Game, 'gameType'> | undefined): boolean {
  return game?.gameType === 'scrimmage';
}

/**
 * Whose roster fills a side of a game. In a scrimmage both squads are drawn
 * from our team, so new players and placeholders join our roster.
 */
export function rosterTeamId(game: Game, sideTeamId: Id): Id {
  return isScrimmage(game) ? game.teamId : sideTeamId;
}

/** Which team bats in a half inning. */
export function battingTeamId(game: Game, half: 'top' | 'bottom'): Id {
  const awayId = game.homeAway === 'away' ? game.teamId : game.opponentId;
  const homeId = game.homeAway === 'home' ? game.teamId : game.opponentId;
  return half === 'top' ? awayId : homeId;
}

export function otherTeamId(game: Game, teamId: Id): Id {
  return teamId === game.teamId ? game.opponentId : game.teamId;
}

export function defaultScoreboard(gameId: Id): Scoreboard {
  return { gameId, inning: 1, half: 'top', ourRuns: 0, theirRuns: 0, outs: 0, on1: false, on2: false, on3: false };
}

export function getScoreboard(gameId: Id): Scoreboard {
  return getSettings().scoreboards[gameId] ?? defaultScoreboard(gameId);
}

export function setScoreboard(sb: Scoreboard) {
  updateSettings({ scoreboards: { ...getSettings().scoreboards, [sb.gameId]: sb } });
}

/** Current occupant of each lineup spot for a team in a game (highest order wins). */
export function currentLineup(slots: LineupSlot[], gameId: Id, teamId: Id): Map<number, LineupSlot> {
  const m = new Map<number, LineupSlot>();
  for (const s of slots) {
    if (s.gameId !== gameId || s.teamId !== teamId) continue;
    const cur = m.get(s.spot);
    if (!cur || s.order > cur.order) m.set(s.spot, s);
  }
  return m;
}
