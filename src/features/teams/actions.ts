/**
 * Write actions for teams, seasons, players, roster entries and scheduled
 * games. Screens call these instead of touching the store directly, so the
 * rules from the spec live in one place:
 *
 * - A player is one record for their whole time with a team; each season only
 *   adds a roster entry (with that season's number).
 * - Starting a new season copies the active roster forward.
 * - Nothing that has charted pitches is deleted; players are deactivated and
 *   games keep their data.
 */
import { create, ensureOurTeam, ensureScrimmageSquad, getScoreboard, setScoreboard, update } from '@/data/repo';
import { getRecord, getSettings, getTable, remove, transact, updateSettings } from '@/data/store';
import type {
  Bats,
  Game,
  GameStatus,
  GameType,
  HomeAway,
  Id,
  Player,
  Position,
  Season,
  Team,
  Throws,
} from '@/data/types';
import { carryForwardEntries } from '@/features/roster/logic';

// Teams -----------------------------------------------------------------------

export interface TeamInput {
  name: string;
  shortName?: string;
  notes?: string;
}

export function defaultShortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return words.map((w) => w[0]).join('').slice(0, 4).toUpperCase();
  return name.trim().slice(0, 3).toUpperCase();
}

export function createOpponent(input: TeamInput): Team {
  return create('teams', {
    name: input.name.trim(),
    shortName: input.shortName?.trim() || defaultShortName(input.name),
    isOurs: false,
    notes: input.notes?.trim() || undefined,
  });
}

export function updateTeam(id: Id, input: TeamInput): Team | undefined {
  return update('teams', id, {
    name: input.name.trim(),
    shortName: input.shortName?.trim() || defaultShortName(input.name),
    notes: input.notes?.trim() || undefined,
  });
}

/** An opponent can be deleted only if no game has been scheduled against it. */
export function canDeleteOpponent(id: Id): boolean {
  const t = getRecord('teams', id);
  if (!t || t.isOurs) return false;
  return !getTable('games').some((g) => g.opponentId === id);
}

export function deleteOpponent(id: Id): boolean {
  if (!canDeleteOpponent(id)) return false;
  transact(() => {
    const playerIds = getTable('players').filter((p) => p.teamId === id).map((p) => p.id);
    remove('rosterEntries', getTable('rosterEntries').filter((e) => e.teamId === id).map((e) => e.id));
    remove('players', playerIds);
    remove('teams', id);
  });
  return true;
}

// Seasons ---------------------------------------------------------------------

export interface SeasonInput {
  name: string;
  startDate?: string;
  endDate?: string;
  inningsPerGame?: number;
}

/** Used when a season has no innings set (and for games with no season). */
export const DEFAULT_INNINGS = 7;

export function validInnings(n: number | undefined): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 15;
}

/** Innings per game for a season, falling back to the active season, then 7. */
export function inningsForSeason(seasonId?: Id | null): number {
  const s = getRecord('seasons', seasonId ?? undefined) ?? getRecord('seasons', getSettings().activeSeasonId);
  return validInnings(s?.inningsPerGame) ? s!.inningsPerGame! : DEFAULT_INNINGS;
}

export function seasonsForOurTeam(): Season[] {
  const us = ensureOurTeam();
  return getTable('seasons')
    .filter((s) => s.teamId === us.id)
    .sort((a, b) => (b.startDate ?? b.createdAt).localeCompare(a.startDate ?? a.createdAt));
}

/** Make a season the active one (new games and roster adds go to it). */
export function setActiveSeason(id: Id) {
  transact(() => {
    for (const s of getTable('seasons')) {
      if (s.isActive !== (s.id === id)) update('seasons', s.id, { isActive: s.id === id });
    }
    updateSettings({ activeSeasonId: id });
  });
}

/**
 * Create a season for our team. With copyFromSeasonId, every active player
 * on that season's roster is carried forward with the same number; with
 * copyFromSeasonId === 'all', every active player is. The new season becomes
 * active when makeActive is set (default when it is the first season).
 */
export function createSeason(
  input: SeasonInput,
  opts: { copyFromSeasonId?: Id | 'all' | null; makeActive?: boolean } = {},
): Season {
  return transact(() => {
    const us = ensureOurTeam();
    const isFirst = !getTable('seasons').some((s) => s.teamId === us.id);
    const season = create('seasons', {
      name: input.name.trim(),
      startDate: input.startDate || undefined,
      endDate: input.endDate || undefined,
      inningsPerGame: validInnings(input.inningsPerGame) ? input.inningsPerGame : DEFAULT_INNINGS,
      teamId: us.id,
      isActive: false,
    });
    if (opts.copyFromSeasonId) {
      const entries = carryForwardEntries(
        getTable('players'),
        getTable('rosterEntries'),
        us.id,
        opts.copyFromSeasonId === 'all' ? null : opts.copyFromSeasonId,
        season.id,
      );
      for (const e of entries) create('rosterEntries', e);
    }
    if (opts.makeActive ?? isFirst) setActiveSeason(season.id);
    return getRecord('seasons', season.id)!;
  });
}

/**
 * Edit a season. Changing innings per game also updates the season's games
 * that haven't started, unless applyToScheduled is false; games already
 * played or in progress keep what they had.
 */
export function updateSeason(
  id: Id,
  input: SeasonInput,
  opts: { applyToScheduled?: boolean } = {},
): Season | undefined {
  return transact(() => {
    const before = getRecord('seasons', id);
    const innings = validInnings(input.inningsPerGame) ? input.inningsPerGame : before?.inningsPerGame;
    const s = update('seasons', id, {
      name: input.name.trim(),
      startDate: input.startDate || undefined,
      endDate: input.endDate || undefined,
      inningsPerGame: innings,
    });
    const oldInnings = before?.inningsPerGame ?? DEFAULT_INNINGS;
    if (s && innings && innings !== oldInnings && opts.applyToScheduled !== false) {
      for (const g of getTable('games')) {
        if (g.seasonId === id && g.status === 'scheduled' && g.inningsScheduled === oldInnings) {
          update('games', g.id, { inningsScheduled: innings });
        }
      }
    }
    return s;
  });
}

/** A season can be deleted only while it has no games. Roster entries go with it. */
export function canDeleteSeason(id: Id): boolean {
  return !getTable('games').some((g) => g.seasonId === id);
}

export function deleteSeason(id: Id): boolean {
  if (!canDeleteSeason(id)) return false;
  transact(() => {
    remove('rosterEntries', getTable('rosterEntries').filter((e) => e.seasonId === id).map((e) => e.id));
    remove('seasons', id);
    if (getSettings().activeSeasonId === id) {
      const next = seasonsForOurTeam()[0];
      if (next) setActiveSeason(next.id);
      else updateSettings({ activeSeasonId: undefined });
    }
  });
  return true;
}

/** Suggested name for the next season, e.g. "Spring 2027". */
export function suggestSeasonName(date = new Date()): string {
  const m = date.getMonth();
  const y = date.getFullYear();
  if (m >= 9) return `Spring ${y + 1}`;
  if (m <= 4) return `Spring ${y}`;
  return m <= 7 ? `Summer ${y}` : `Fall ${y}`;
}

// Players ---------------------------------------------------------------------

export interface PlayerInput {
  firstName: string;
  lastName: string;
  number?: string;
  bats?: Bats;
  throws?: Throws;
  positions: Position[];
  notes?: string;
}

function clean(input: PlayerInput) {
  return {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    number: input.number?.trim() || undefined,
    bats: input.bats,
    throws: input.throws,
    positions: input.positions,
    notes: input.notes?.trim() || undefined,
  };
}

/**
 * Add a player to a team, and to a season's roster when seasonId is given.
 * For our team the season defaults to the active season.
 */
export function addPlayer(teamId: Id, input: PlayerInput, seasonId?: Id | null): Player {
  return transact(() => {
    const team = getRecord('teams', teamId);
    const season = seasonId === undefined && team?.isOurs ? getSettings().activeSeasonId : seasonId;
    const player = create('players', { teamId, ...clean(input), active: true });
    if (season) addToSeason(player.id, season, player.number);
    return player;
  });
}

/**
 * Edit a player. The number edited is the default number; when seasonId is
 * given, that season's roster entry gets the same number.
 */
export function updatePlayer(id: Id, input: PlayerInput, seasonId?: Id | null): Player | undefined {
  return transact(() => {
    const p = update('players', id, clean(input));
    if (p && seasonId) {
      const e = getTable('rosterEntries').find((r) => r.playerId === id && r.seasonId === seasonId);
      if (e) update('rosterEntries', e.id, { number: p.number });
    }
    return p;
  });
}

export function setPlayerActive(id: Id, active: boolean) {
  update('players', id, { active });
}

export function addToSeason(playerId: Id, seasonId: Id, number?: string) {
  const p = getRecord('players', playerId);
  if (!p) return;
  const exists = getTable('rosterEntries').some((e) => e.playerId === playerId && e.seasonId === seasonId);
  if (exists) return;
  create('rosterEntries', { teamId: p.teamId, seasonId, playerId, number: number ?? p.number });
}

export function removeFromSeason(playerId: Id, seasonId: Id) {
  remove(
    'rosterEntries',
    getTable('rosterEntries')
      .filter((e) => e.playerId === playerId && e.seasonId === seasonId)
      .map((e) => e.id),
  );
}

/** True if the player appears in any charted game (lineup, pitching or pitches). */
export function playerHasGameData(id: Id): boolean {
  return (
    getTable('lineupSlots').some((s) => s.playerId === id) ||
    getTable('pitchingAppearances').some((a) => a.pitcherId === id) ||
    getTable('plateAppearances').some((pa) => pa.batterId === id || pa.pitcherId === id) ||
    getTable('bullpens').some((b) => b.pitcherId === id)
  );
}

/** Delete a player only if they never appeared in a game; otherwise deactivate. */
export function deleteOrDeactivatePlayer(id: Id): 'deleted' | 'deactivated' {
  if (playerHasGameData(id)) {
    setPlayerActive(id, false);
    return 'deactivated';
  }
  transact(() => {
    remove('rosterEntries', getTable('rosterEntries').filter((e) => e.playerId === id).map((e) => e.id));
    remove('players', id);
  });
  return 'deleted';
}

// Games -----------------------------------------------------------------------

export interface GameInput {
  /** Ignored for scrimmages: the other side is our hidden second squad. */
  opponentId: Id;
  /** 'scrimmage' puts our players on both sides; defaults to 'game'. */
  gameType?: GameType;
  date: string;
  time?: string;
  homeAway: HomeAway;
  location?: string;
  /** Defaults to the season's innings per game. */
  inningsScheduled?: number;
  seasonId?: Id;
  notes?: string;
}

/** Put a game on the schedule (no lineups yet; pre-game setup adds them). */
export function scheduleGame(input: GameInput): Game {
  const us = ensureOurTeam();
  const seasonId = input.seasonId ?? getSettings().activeSeasonId;
  const scrimmage = input.gameType === 'scrimmage';
  return create('games', {
    teamId: us.id,
    opponentId: scrimmage ? ensureScrimmageSquad(us).id : input.opponentId,
    gameType: scrimmage ? 'scrimmage' : undefined,
    seasonId,
    date: input.date,
    time: input.time || undefined,
    homeAway: input.homeAway,
    location: input.location?.trim() || undefined,
    inningsScheduled: validInnings(input.inningsScheduled) ? input.inningsScheduled : inningsForSeason(seasonId),
    status: 'scheduled',
    notes: input.notes?.trim() || undefined,
  });
}

export function updateGame(id: Id, input: Partial<GameInput>): Game | undefined {
  // Game type is set when the game is added; the sides' lineups depend on it.
  const { gameType: _type, ...rest } = input;
  const patch: Partial<Game> = { ...rest };
  if (getRecord('games', id)?.gameType === 'scrimmage') delete patch.opponentId;
  if ('time' in input) patch.time = input.time || undefined;
  if ('location' in input) patch.location = input.location?.trim() || undefined;
  if ('notes' in input) patch.notes = input.notes?.trim() || undefined;
  return update('games', id, patch);
}

export function setGameStatus(id: Id, status: GameStatus) {
  update('games', id, { status });
}

/** Final score, taken from the hand-set scoreboard. */
export function setFinalScore(gameId: Id, ourRuns: number, theirRuns: number) {
  setScoreboard({ ...getScoreboard(gameId), ourRuns, theirRuns });
}

export function gameHasChartData(id: Id): boolean {
  return getTable('plateAppearances').some((pa) => pa.gameId === id);
}

/** Only games with nothing charted can be deleted (spec: nothing final is deleted). */
export function canDeleteGame(id: Id): boolean {
  const g = getRecord('games', id);
  return !!g && g.status !== 'final' && !gameHasChartData(id);
}

export function deleteGame(id: Id): boolean {
  if (!canDeleteGame(id)) return false;
  transact(() => {
    remove('lineupSlots', getTable('lineupSlots').filter((s) => s.gameId === id).map((s) => s.id));
    remove(
      'pitchingAppearances',
      getTable('pitchingAppearances').filter((a) => a.gameId === id).map((a) => a.id),
    );
    const { [id]: _drop, ...rest } = getSettings().scoreboards;
    updateSettings({ scoreboards: rest });
    remove('games', id);
  });
  return true;
}

// First-run setup -------------------------------------------------------------

export interface SetupInput {
  teamName: string;
  shortName?: string;
  season: SeasonInput;
}

/**
 * First-run setup, like creating a team in GameChanger: name our team and
 * create its first season (with innings per game), which becomes active.
 */
export function completeSetup(input: SetupInput): Season {
  return transact(() => {
    const us = ensureOurTeam();
    updateTeam(us.id, { name: input.teamName, shortName: input.shortName, notes: us.notes });
    const season = createSeason(input.season, { copyFromSeasonId: 'all', makeActive: true });
    updateSettings({ setupDone: true });
    return season;
  });
}

export function skipSetup() {
  updateSettings({ setupDone: true });
}
