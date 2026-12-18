/**
 * Shared data model for the whole app.
 *
 * The pitch is the atom: every stat is computed from stored pitches and the
 * situation copied onto them, so new reports never need data re-entered.
 * Our team and opponents are the same kind of record (Team.isOurs marks ours).
 *
 * All ids are strings (see newId()). All dates are ISO strings (YYYY-MM-DD for
 * calendar dates, full ISO timestamps for createdAt/updatedAt).
 */

export type Id = string;

/** Fields every stored record carries. */
export interface BaseRecord {
  id: Id;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Teams, seasons, players, rosters
// ---------------------------------------------------------------------------

export interface Team extends BaseRecord {
  name: string;
  shortName: string;
  /** true for our own team; every other team is an opponent we built by hand. */
  isOurs: boolean;
  /** Set on the hidden second squad used for intrasquad scrimmages: the id of
   * the team whose players fill both sides. Never listed as an opponent. */
  scrimmageOf?: Id;
  notes?: string;
}

export interface Season extends BaseRecord {
  name: string; // e.g. "Spring 2027"
  startDate?: string;
  endDate?: string;
  /** Our team this season belongs to. */
  teamId: Id;
  isActive: boolean;
  /** Regulation innings per game this season (e.g. 7 for high school); new games default to it. */
  inningsPerGame?: number;
}

export type Bats = 'L' | 'R' | 'S';
export type Throws = 'L' | 'R';

export type Position =
  | 'P' | 'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF' | 'DH' | 'EH' | 'UT';

/**
 * One person on one team, for their whole time with that team (stats roll
 * forward across seasons). A player who changes teams gets a new record.
 */
export interface Player extends BaseRecord {
  teamId: Id;
  firstName: string;
  lastName: string;
  /** Default jersey number; a season's RosterEntry can override it. */
  number?: string;
  bats?: Bats;
  throws?: Throws;
  positions: Position[];
  active: boolean;
  notes?: string;
}

/** A player's membership on a team for a season (with that season's number). */
export interface RosterEntry extends BaseRecord {
  teamId: Id;
  seasonId: Id;
  playerId: Id;
  number?: string;
}

// ---------------------------------------------------------------------------
// Games
// ---------------------------------------------------------------------------

export type GameStatus = 'scheduled' | 'in_progress' | 'final';

/** Why a game ended: played out, or called early. */
export type GameEndReason = 'complete' | 'mercy' | 'rain' | 'darkness' | 'time_limit' | 'forfeit' | 'other';
export type HomeAway = 'home' | 'away';
/** A real game against an opponent, or an intrasquad scrimmage (our players on both sides). */
export type GameType = 'game' | 'scrimmage';
export type Half = 'top' | 'bottom';

export interface Game extends BaseRecord {
  seasonId?: Id;
  /** Our team. */
  teamId: Id;
  /** The other side. In a scrimmage, the hidden second squad (Team.scrimmageOf). */
  opponentId: Id;
  /** Missing means 'game' (every game saved before scrimmages existed). */
  gameType?: GameType;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm, optional
  /** Whether WE are home or away. */
  homeAway: HomeAway;
  location?: string;
  inningsScheduled: number;
  status: GameStatus;
  /** Set when the game is ended from the chart. */
  endReason?: GameEndReason;
  endNote?: string;
  /** Inning and half in progress when the game ended. */
  endedInning?: number;
  endedHalf?: Half;
  notes?: string;
}

/**
 * The live game situation shown in the chart's corner, set by hand by the
 * charter. Never derived from results. One per game.
 */
export interface Scoreboard {
  gameId: Id;
  inning: number;
  half: Half;
  ourRuns: number;
  theirRuns: number;
  outs: number; // 0..2 (3rd out flips the half inning)
  on1: boolean;
  on2: boolean;
  on3: boolean;
}

/** Copy of the scoreboard saved on every pitch. */
export type Situation = Omit<Scoreboard, 'gameId'>;

/**
 * Who bats in a lineup spot. A substitution adds a new slot for the same
 * spot with enteredInning set and replacesPlayerId pointing at the old one.
 * The current occupant of a spot is the slot with the highest `order`.
 */
export interface LineupSlot extends BaseRecord {
  gameId: Id;
  teamId: Id;
  /** 1..9 (or more for DH / extra hitter / continuous batting orders). */
  spot: number;
  playerId: Id;
  position?: Position;
  enteredInning?: number;
  replacesPlayerId?: Id;
  /** Increases with each change in this spot; 0 for the starter. */
  order: number;
}

/** A pitcher's stint in a game. */
export interface PitchingAppearance extends BaseRecord {
  gameId: Id;
  teamId: Id;
  pitcherId: Id;
  enteredInning: number;
  leftInning?: number;
  /** Sequence within the team's game; 0 for the starter. */
  order: number;
}

// ---------------------------------------------------------------------------
// Plate appearances and pitches
// ---------------------------------------------------------------------------

export type PitchTypeCode = 'FB' | '2S' | 'CT' | 'CB' | 'SL' | 'CH' | 'SP' | 'KN' | 'OT';

export interface PitchType {
  code: PitchTypeCode;
  name: string;
  active: boolean;
}

/**
 * Result of one pitch, matching the paper legend:
 * B ball · C called strike · S swinging strike · F foul · X ball in play · HB hit by pitch
 */
export type PitchResult = 'B' | 'C' | 'S' | 'F' | 'X' | 'HB';

export type BattedBallType = 'bunt' | 'ground' | 'line' | 'fly';

/**
 * Final result of a plate appearance (the square's RESULT box).
 * KL = strikeout looking (backwards K).
 * K_DROP = dropped third strike, batter reaches (still a strikeout for the pitcher).
 * OUT_ON_BASES = third out made on the bases; the at-bat stops and the same
 *   batter leads off the next inning with a fresh count. Not a completed PA.
 */
export type PAResult =
  | 'K' | 'KL' | 'K_DROP'
  | 'BB' | 'IBB' | 'HBP'
  | '1B' | '2B' | '3B' | 'HR'
  | 'GO' | 'LO' | 'FO' | 'PO'
  | 'SAC' | 'SF' | 'DP'
  | 'E' | 'FC'
  | 'CI' | 'BI'
  | 'OUT_ON_BASES';

/** A point on the field diagram. Home plate is (0,0); y grows toward center
 * field; the outfield fence arc has radius 1. So (0, 1) is straightaway CF at
 * the fence, (-0.707, 0.707) is the left-field foul pole. */
export interface FieldPoint {
  x: number;
  y: number;
}

/** One batter's turn: one square on the sheet. */
export interface PlateAppearance extends BaseRecord {
  gameId: Id;
  /** The team batting (whose sheet this square is on). */
  battingTeamId: Id;
  /** The team pitching. */
  fieldingTeamId: Id;
  inning: number;
  half: Half;
  batterId: Id;
  /** Pitcher credited with the result: the one on the mound when it ended
   * (decided Dec 17, 2026, on purpose, even where official scoring differs). */
  pitcherId?: Id;
  /** 1..9 lineup spot (row on the sheet). */
  spot: number;
  /** 1.. sheet column (1-5 on page 1, 6-10 on page 2, ...). */
  column: number;
  result?: PAResult;
  /** Optional scoring notation, e.g. "6-3", "F8". */
  notation?: string;
  battedBallType?: BattedBallType;
  /** Where the ball went (end of the line from home plate). */
  hitLocation?: FieldPoint;
  /** Count when the PA ended, e.g. balls 3 strikes 2. */
  endBalls?: number;
  endStrikes?: number;
}

/** One pitch, with the game situation when it was thrown. */
export interface Pitch extends BaseRecord {
  gameId: Id;
  plateAppearanceId: Id;
  /** Pitcher shown on the pitcher indicator when the pitch was saved. */
  pitcherId: Id;
  batterId: Id;
  battingTeamId: Id;
  fieldingTeamId: Id;
  /** 1-based pitch number within the plate appearance. */
  number: number;
  /** Count before the pitch. */
  ballsBefore: number;
  strikesBefore: number;
  type: PitchTypeCode;
  result: PitchResult;
  /** Lineup spot of the batter (copied for easy filtering). */
  spot: number;
  /** Copy of the scoreboard at the moment of the pitch. */
  situation: Situation;
  /** Optional extras (open questions in the spec). */
  zone?: { x: number; y: number };
  velocity?: number;
}

// ---------------------------------------------------------------------------
// Bullpens
// ---------------------------------------------------------------------------

/** A bullpen session: one of our pitchers throwing with no hitter. */
export interface Bullpen extends BaseRecord {
  /** Our team. */
  teamId: Id;
  pitcherId: Id;
  seasonId?: Id;
  date: string; // YYYY-MM-DD
  status: 'in_progress' | 'final';
  notes?: string;
}

/** One bullpen pitch: just its type and whether it was a strike. */
export interface BullpenPitch extends BaseRecord {
  bullpenId: Id;
  /** Copied from the bullpen for easy filtering. */
  pitcherId: Id;
  /** 1-based order within the session. */
  number: number;
  type: PitchTypeCode;
  strike: boolean;
}

// ---------------------------------------------------------------------------
// Table registry used by the store
// ---------------------------------------------------------------------------

export interface Tables {
  teams: Team;
  seasons: Season;
  players: Player;
  rosterEntries: RosterEntry;
  games: Game;
  lineupSlots: LineupSlot;
  pitchingAppearances: PitchingAppearance;
  plateAppearances: PlateAppearance;
  pitches: Pitch;
  bullpens: Bullpen;
  bullpenPitches: BullpenPitch;
}

export type TableName = keyof Tables;

export const TABLE_NAMES: TableName[] = [
  'teams',
  'seasons',
  'players',
  'rosterEntries',
  'games',
  'lineupSlots',
  'pitchingAppearances',
  'plateAppearances',
  'pitches',
  'bullpens',
  'bullpenPitches',
];

/** Small key/value settings (pitch type list, scoreboards, app settings). */
export interface Settings {
  ourTeamId?: Id;
  activeSeasonId?: Id;
  /** True once first-run team and season setup has been completed or skipped. */
  setupDone?: boolean;
  pitchTypes: PitchType[];
  /** Live scoreboard per game. */
  scoreboards: Record<Id, Scoreboard>;
}
