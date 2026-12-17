/**
 * Realistic sample games for reviewing the stat reports.
 *
 * Simulates full games pitch by pitch (both halves): pitchers with their own
 * arsenals and count tendencies, hitters with their own approach and weak
 * pitch types, a hand-style scoreboard copied onto every pitch, pitching
 * changes, steals between pitches, and batted balls with field locations.
 *
 * Every sample record's id starts with "sample-" so it can be removed cleanly.
 * Deterministic: the same seed gives the same games.
 */
import { getTable, remove, transact, upsert } from '@/data/store';
import type {
  BattedBallType,
  Bats,
  FieldPoint,
  Game,
  LineupSlot,
  PAResult,
  Pitch,
  PitchingAppearance,
  PitchResult,
  PitchTypeCode,
  PlateAppearance,
  Player,
  Position,
  RosterEntry,
  Season,
  Situation,
  TableName,
  Team,
  Throws,
} from '@/data/types';

export const SAMPLE_PREFIX = 'sample-';

// ---------------------------------------------------------------------------
// Random helpers (mulberry32)
// ---------------------------------------------------------------------------

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rand = () => number;

function pick<T>(r: Rand, weights: [T, number][]): T {
  const total = weights.reduce((t, [, w]) => t + Math.max(0, w), 0);
  let x = r() * total;
  for (const [v, w] of weights) {
    x -= Math.max(0, w);
    if (x <= 0) return v;
  }
  return weights[weights.length - 1][0];
}

const between = (r: Rand, a: number, b: number) => a + (b - a) * r();

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------

interface HitterProfile {
  /** 0..1, how often they swing in general. */
  aggression: number;
  /** 0..1, contact skill (lower whiff). */
  contact: number;
  /** 0..1, quality of contact (hit rate on balls in play). */
  power: number;
  /** Extra whiff multiplier on these pitch types. */
  weakVs: PitchTypeCode[];
  /** Batted ball mix weights. */
  gb: number;
  ld: number;
  fb: number;
  /** 0..1, how much they pull the ball. */
  pull: number;
}

interface PitcherProfile {
  /** Arsenal weights overall. */
  arsenal: Partial<Record<PitchTypeCode, number>>;
  /** Favorite out pitch with two strikes. */
  outPitch: PitchTypeCode;
  /** 0..1, strike-throwing. */
  control: number;
  /** 0..1, ability to miss bats. */
  stuff: number;
  stamina: number; // pitch count before tiring
  velo: number;
}

interface PlayerSpec {
  first: string;
  last: string;
  number: string;
  bats: Bats;
  throws: Throws;
  positions: Position[];
  hitter?: HitterProfile;
  pitcher?: PitcherProfile;
  /** Seasons on the roster: 0 = first season, 1 = second. */
  seasons: number[];
}

const H = (
  aggression: number,
  contact: number,
  power: number,
  weakVs: PitchTypeCode[],
  mix: [number, number, number],
  pull = 0.5,
): HitterProfile => ({ aggression, contact, power, weakVs, gb: mix[0], ld: mix[1], fb: mix[2], pull });

const P = (
  arsenal: Partial<Record<PitchTypeCode, number>>,
  outPitch: PitchTypeCode,
  control: number,
  stuff: number,
  stamina: number,
  velo: number,
): PitcherProfile => ({ arsenal, outPitch, control, stuff, stamina, velo });

const OUR_PLAYERS: PlayerSpec[] = [
  { first: 'Jake', last: 'Morales', number: '2', bats: 'L', throws: 'R', positions: ['CF'], seasons: [0, 1], hitter: H(0.45, 0.8, 0.45, ['CB'], [0.45, 0.3, 0.25], 0.55) },
  { first: 'Tyler', last: 'Brooks', number: '7', bats: 'R', throws: 'R', positions: ['SS'], seasons: [0, 1], hitter: H(0.55, 0.7, 0.55, ['SL'], [0.4, 0.3, 0.3], 0.6) },
  { first: 'Carson', last: 'Hale', number: '24', bats: 'R', throws: 'R', positions: ['1B'], seasons: [0, 1], hitter: H(0.65, 0.55, 0.8, ['CH', 'SL'], [0.3, 0.25, 0.45], 0.7) },
  { first: 'Diego', last: 'Ramirez', number: '12', bats: 'S', throws: 'R', positions: ['C'], seasons: [0, 1], hitter: H(0.5, 0.7, 0.55, ['CH'], [0.4, 0.3, 0.3]) },
  { first: 'Owen', last: 'Fletcher', number: '15', bats: 'L', throws: 'L', positions: ['RF', 'P'], seasons: [0, 1], hitter: H(0.6, 0.6, 0.65, ['CB', 'SL'], [0.35, 0.25, 0.4], 0.65) },
  { first: 'Mason', last: 'Lee', number: '5', bats: 'R', throws: 'R', positions: ['3B'], seasons: [0, 1], hitter: H(0.4, 0.75, 0.45, ['CB'], [0.5, 0.25, 0.25]) },
  { first: 'Eli', last: 'Turner', number: '9', bats: 'R', throws: 'R', positions: ['2B'], seasons: [0, 1], hitter: H(0.35, 0.8, 0.35, ['SL'], [0.55, 0.25, 0.2], 0.4) },
  { first: 'Grant', last: 'Walsh', number: '21', bats: 'L', throws: 'L', positions: ['LF'], seasons: [0], hitter: H(0.55, 0.6, 0.5, ['CH', 'CB'], [0.4, 0.25, 0.35]) },
  { first: 'Noah', last: 'Kim', number: '3', bats: 'R', throws: 'R', positions: ['LF', 'DH'], seasons: [1], hitter: H(0.5, 0.7, 0.5, ['SL'], [0.45, 0.3, 0.25]) },
  { first: 'Lucas', last: 'Price', number: '18', bats: 'R', throws: 'R', positions: ['DH', '1B'], seasons: [0, 1], hitter: H(0.6, 0.5, 0.7, ['CB', 'CH'], [0.3, 0.25, 0.45], 0.7) },
  { first: 'Ryan', last: 'Cole', number: '11', bats: 'R', throws: 'R', positions: ['UT'], seasons: [1], hitter: H(0.45, 0.65, 0.4, ['CB'], [0.5, 0.25, 0.25]) },
  // Pitchers
  { first: 'Ben', last: 'Carter', number: '31', bats: 'R', throws: 'R', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 55, CB: 22, CH: 15, SL: 8 }, 'CB', 0.7, 0.65, 95, 84) },
  { first: 'Austin', last: 'Reyes', number: '22', bats: 'L', throws: 'L', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 60, SL: 25, CH: 15 }, 'SL', 0.6, 0.6, 85, 80) },
  { first: 'Cole', last: 'Jensen', number: '34', bats: 'R', throws: 'R', positions: ['P'], seasons: [1], pitcher: P({ FB: 50, '2S': 15, CH: 20, CB: 15 }, 'CH', 0.65, 0.55, 80, 82) },
  { first: 'Wyatt', last: 'Dunn', number: '40', bats: 'R', throws: 'R', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 70, SL: 30 }, 'SL', 0.55, 0.55, 40, 81) },
];

interface OppSpec {
  name: string;
  short: string;
  players: PlayerSpec[];
}

function oppRoster(r: Rand, names: [string, string][], pitchers: PlayerSpec[]): PlayerSpec[] {
  const positions: Position[] = ['CF', 'SS', '2B', '1B', 'C', '3B', 'LF', 'RF', 'DH', 'UT'];
  const weak: PitchTypeCode[][] = [['CB'], ['SL'], ['CH'], ['CB', 'SL'], ['CH', 'CB'], []];
  return [
    ...names.map(([first, last], i) => {
      const bats: Bats = pick(r, [['R', 6], ['L', 3], ['S', 1]]);
      const power = between(r, 0.3, 0.8);
      return {
        first,
        last,
        number: String(Math.floor(between(r, 1, 50))),
        bats,
        throws: (bats === 'L' && r() < 0.6 ? 'L' : 'R') as Throws,
        positions: [positions[i % positions.length]],
        seasons: [0, 1],
        hitter: H(
          between(r, 0.3, 0.7),
          between(r, 0.45, 0.85),
          power,
          weak[Math.floor(r() * weak.length)],
          [between(r, 0.3, 0.55), between(r, 0.2, 0.3), between(r, 0.2, 0.45)],
          between(r, 0.35, 0.75),
        ),
      } as PlayerSpec;
    }),
    ...pitchers,
  ];
}

function opponents(r: Rand): OppSpec[] {
  return [
    {
      name: 'Riverside Hawks',
      short: 'RIV',
      players: oppRoster(
        r,
        [['Caleb', 'Ortiz'], ['Brady', 'Simmons'], ['Hunter', 'Vance'], ['Logan', 'Pierce'], ['Jace', 'Whitfield'], ['Cody', 'Marsh'], ['Evan', 'Gill'], ['Trent', 'Boyd'], ['Sam', 'Ochoa'], ['Nick', 'Lund']],
        [
          { first: 'Drew', last: 'Hollis', number: '17', bats: 'R', throws: 'R', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 50, SL: 30, CH: 20 }, 'SL', 0.65, 0.7, 95, 86) },
          { first: 'Kyle', last: 'Banks', number: '28', bats: 'L', throws: 'L', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 55, CB: 35, CH: 10 }, 'CB', 0.55, 0.55, 60, 79) },
        ],
      ),
    },
    {
      name: 'Lakeview Bulldogs',
      short: 'LAK',
      players: oppRoster(
        r,
        [['Gavin', 'Reed'], ['Isaac', 'Moreno'], ['Parker', 'Hayes'], ['Blake', 'Foster'], ['Chase', 'Rivera'], ['Aiden', 'Shaw'], ['Colton', 'Webb'], ['Zach', 'Tran'], ['Miles', 'Grant']],
        [
          { first: 'Tanner', last: 'Wolfe', number: '8', bats: 'R', throws: 'R', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 45, '2S': 20, CH: 25, CB: 10 }, 'CH', 0.75, 0.55, 100, 83) },
          { first: 'Seth', last: 'Ballard', number: '33', bats: 'R', throws: 'R', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 65, SL: 35 }, 'SL', 0.5, 0.65, 50, 85) },
        ],
      ),
    },
    {
      name: 'Central Wildcats',
      short: 'CEN',
      players: oppRoster(
        r,
        [['Jordan', 'Fields'], ['Micah', 'Stone'], ['Bryce', 'Kemp'], ['Luke', 'Harmon'], ['Dylan', 'Price'], ['Wade', 'Collins'], ['Garrett', 'Nash'], ['Ty', 'Benson'], ['Reid', 'Alvarez']],
        [
          { first: 'Jonah', last: 'Pratt', number: '10', bats: 'L', throws: 'L', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 55, CB: 25, CH: 20 }, 'CB', 0.6, 0.6, 90, 80) },
          { first: 'Ian', last: 'Murphy', number: '45', bats: 'R', throws: 'R', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 60, CT: 20, SL: 20 }, 'CT', 0.65, 0.5, 60, 83) },
        ],
      ),
    },
    {
      name: 'North Ridge Knights',
      short: 'NRK',
      players: oppRoster(
        r,
        [['Mateo', 'Diaz'], ['Brody', 'Lane'], ['Easton', 'Cruz'], ['Holden', 'Ross'], ['Kai', 'Bennett'], ['Jesse', 'Dalton'], ['Rowan', 'Hart'], ['Levi', 'Sutton'], ['Max', 'Ferris']],
        [
          { first: 'Ethan', last: 'Cross', number: '19', bats: 'R', throws: 'R', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 50, SP: 25, SL: 25 }, 'SP', 0.6, 0.75, 95, 87) },
          { first: 'Cooper', last: 'Vaughn', number: '27', bats: 'L', throws: 'L', positions: ['P'], seasons: [0, 1], pitcher: P({ FB: 60, CH: 25, CB: 15 }, 'CH', 0.65, 0.5, 60, 78) },
        ],
      ),
    },
  ];
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

interface SimPlayer {
  rec: Player;
  spec: PlayerSpec;
}

interface SimTeam {
  team: Team;
  hitters: SimPlayer[];
  pitchers: SimPlayer[];
}

const BREAKING: PitchTypeCode[] = ['CB', 'SL', 'SP', 'KN'];

function choosePitchType(r: Rand, p: PitcherProfile, balls: number, strikes: number): PitchTypeCode {
  const w: [PitchTypeCode, number][] = (Object.entries(p.arsenal) as [PitchTypeCode, number][]).map(([t, base]) => {
    let x = base;
    const isFb = t === 'FB' || t === '2S' || t === 'CT';
    if (balls === 0 && strikes === 0) x *= isFb ? 1.3 : 0.8; // first pitch: establish the fastball
    if (balls > strikes) x *= isFb ? 1.6 : 0.6; // behind: come in with the heater
    if (strikes > balls) x *= isFb ? 0.75 : 1.4; // ahead: expand with offspeed
    if (strikes === 2 && t === p.outPitch) x *= 1.8;
    if (balls === 3) x *= isFb ? 2 : 0.4;
    return [t, x];
  });
  return pick(r, w);
}

function choosePitchResult(
  r: Rand,
  p: PitcherProfile,
  h: HitterProfile,
  type: PitchTypeCode,
  balls: number,
  strikes: number,
  fatigue: number,
): PitchResult {
  if (r() < 0.007) return 'HB';
  const breaking = BREAKING.includes(type) || type === 'CH';
  let inZone = 0.48 + (p.control - 0.6) * 0.4 - (breaking ? 0.08 : 0) - fatigue * 0.12;
  if (balls === 3) inZone += 0.1;
  if (strikes === 2 && breaking) inZone -= 0.08;
  const zone = r() < inZone;
  let swing = zone ? 0.55 + h.aggression * 0.35 : 0.12 + h.aggression * 0.35;
  if (balls === 0 && strikes === 0) swing *= 0.75;
  if (balls === 3 && strikes === 0) swing *= 0.15;
  if (strikes === 2) swing = Math.min(0.95, swing + (zone ? 0.25 : 0.15));
  if (h.weakVs.includes(type) && !zone) swing += 0.08; // chases the pitch they struggle with
  if (r() >= swing) return zone ? 'C' : 'B';
  let whiff = 0.12 + p.stuff * 0.22 - h.contact * 0.18 + (breaking ? 0.1 : 0) + (zone ? 0 : 0.15);
  if (h.weakVs.includes(type)) whiff += 0.15;
  whiff -= fatigue * 0.08;
  const roll = r();
  if (roll < whiff) return 'S';
  if (roll < whiff + (1 - whiff) * (strikes === 2 ? 0.5 : 0.42)) return 'F';
  return 'X';
}

interface BipResult {
  type: BattedBallType;
  result: PAResult;
  location: FieldPoint;
  notation?: string;
  /** Runs-scored helper: bases each runner advances (simplified). */
}

const FIELDER_ANGLE: [number, string][] = [
  [-40, '5'], [-20, '6'], [5, '4'], [25, '3'], [45, '3'],
];
const OF_ANGLE: [number, string][] = [
  [-20, '7'], [15, '8'], [46, '9'],
];

function zoneFielder(table: [number, string][], deg: number) {
  for (const [max, pos] of table) if (deg <= max) return pos;
  return table[table.length - 1][1];
}

function simulateBip(
  r: Rand,
  h: HitterProfile,
  batterSide: Throws,
  p: PitcherProfile,
  type: PitchTypeCode,
  sit: Situation,
): BipResult {
  const runnersOn = sit.on1 || sit.on2 || sit.on3;
  const buntChance = sit.on1 && !sit.on3 && sit.outs === 0 && h.power < 0.5 ? 0.12 : 0.015;
  const bbType: BattedBallType = r() < buntChance ? 'bunt' : pick(r, [['ground', h.gb], ['line', h.ld], ['fly', h.fb]]);
  // Angle from straightaway center, degrees; negative = left field.
  const pullDir = batterSide === 'R' ? -1 : 1;
  let deg = (r() < h.pull ? pullDir : -pullDir) * between(r, 0, 42);
  deg = Math.max(-44, Math.min(44, deg + between(r, -6, 6)));
  const quality = h.power * 0.6 + r() * 0.6 - p.stuff * 0.2 - (BREAKING.includes(type) ? 0.05 : 0);
  let dist = 0;
  let result: PAResult;
  let notation: string | undefined;
  switch (bbType) {
    case 'bunt': {
      dist = between(r, 0.06, 0.16);
      if (runnersOn && sit.outs < 2 && r() < 0.75) {
        result = 'SAC';
        notation = r() < 0.5 ? '1-3' : '5-3';
      } else if (r() < 0.3) result = '1B';
      else {
        result = 'GO';
        notation = '2-3';
      }
      break;
    }
    case 'ground': {
      dist = between(r, 0.22, 0.5);
      const pos = zoneFielder(FIELDER_ANGLE, deg);
      const hit = quality > 0.62;
      if (hit) {
        result = '1B';
        dist = between(r, 0.45, 0.6);
      } else if (r() < 0.06) {
        result = 'E';
        notation = `E${pos}`;
      } else if (sit.on1 && sit.outs < 2 && r() < 0.45) {
        result = r() < 0.6 ? 'DP' : 'FC';
        notation = result === 'DP' ? `${pos}-4-3`.replace('4-4', '4-6') : `${pos}-4`;
      } else {
        result = 'GO';
        notation = pos === '3' ? '3U' : `${pos}-3`;
      }
      break;
    }
    case 'line': {
      dist = between(r, 0.35, 0.85);
      if (quality > 0.38) {
        const xbh = r() < h.power * 0.4;
        result = xbh ? (Math.abs(deg) > 25 && r() < 0.15 ? '3B' : '2B') : '1B';
        dist = result === '1B' ? between(r, 0.45, 0.7) : between(r, 0.75, 0.97);
      } else {
        result = 'LO';
        notation = dist > 0.55 ? `L${zoneFielder(OF_ANGLE, deg)}` : `L${zoneFielder(FIELDER_ANGLE, deg)}`;
      }
      break;
    }
    case 'fly': {
      dist = between(r, 0.3, 0.98);
      if (dist < 0.42) {
        result = 'PO';
        notation = `P${zoneFielder(FIELDER_ANGLE, deg)}`;
      } else if (r() < 0.12 + h.power * 0.3 - p.stuff * 0.05) {
        const roll = r();
        if (roll < h.power * h.power * 0.45) {
          result = 'HR';
          dist = between(r, 1.02, 1.15);
        } else if (roll < 0.6) {
          result = r() < 0.12 ? '3B' : '2B';
          dist = between(r, 0.8, 0.97);
        } else {
          result = '1B';
          dist = between(r, 0.55, 0.7);
        }
      } else if (sit.on3 && sit.outs < 2 && dist > 0.6) {
        result = 'SF';
        notation = `SF${zoneFielder(OF_ANGLE, deg)}`;
      } else {
        result = 'FO';
        notation = `F${zoneFielder(OF_ANGLE, deg)}`;
      }
      break;
    }
  }
  const rad = (deg * Math.PI) / 180;
  return {
    type: bbType,
    result,
    notation,
    location: { x: +(Math.sin(rad) * dist).toFixed(3), y: +(Math.cos(rad) * dist).toFixed(3) },
  };
}

interface Bases {
  on1: boolean;
  on2: boolean;
  on3: boolean;
}

/** Simplified base running. Returns runs scored and outs made. */
function advance(r: Rand, b: Bases, result: PAResult, outs: number): { runs: number; outs: number; bases: Bases } {
  let runs = 0;
  let { on1, on2, on3 } = b;
  let o = 0;
  const force = () => {
    if (on1 && on2 && on3) runs++;
    if (on1 && on2) on3 = true;
    if (on1) on2 = true;
    on1 = true;
  };
  switch (result) {
    case 'BB':
    case 'IBB':
    case 'HBP':
    case 'CI':
      force();
      break;
    case 'K_DROP':
    case 'E':
    case '1B': {
      const from1 = on1;
      const from2 = on2;
      if (on3) runs++;
      on3 = false;
      on2 = false;
      if (from2) {
        if (r() < (outs === 2 ? 0.8 : 0.6)) runs++;
        else on3 = true;
      }
      if (from1) {
        if (!on3 && r() < 0.3) on3 = true;
        else on2 = true;
      }
      on1 = true;
      break;
    }
    case '2B':
      runs += (on3 ? 1 : 0) + (on2 ? 1 : 0);
      if (on1 && (outs === 2 || r() < 0.5)) {
        runs++;
        on3 = false;
      } else on3 = on1;
      on2 = true;
      on1 = false;
      break;
    case '3B':
      runs += (on1 ? 1 : 0) + (on2 ? 1 : 0) + (on3 ? 1 : 0);
      on1 = on2 = false;
      on3 = true;
      break;
    case 'HR':
      runs += 1 + (on1 ? 1 : 0) + (on2 ? 1 : 0) + (on3 ? 1 : 0);
      on1 = on2 = on3 = false;
      break;
    case 'SF':
      o = 1;
      if (on3) {
        runs++;
        on3 = false;
      }
      break;
    case 'SAC':
      o = 1;
      if (on3) runs++;
      on3 = on2;
      on2 = on1;
      on1 = false;
      break;
    case 'GO':
      o = 1;
      if (outs < 2) {
        if (on3 && r() < 0.5) {
          runs++;
          on3 = false;
        }
        if (on2 && !on3) {
          on3 = true;
          on2 = false;
        }
        if (on1 && !on2) {
          on2 = true;
          on1 = false;
        }
      }
      break;
    case 'FC':
      o = 1;
      if (on3 && outs < 2 && r() < 0.3) {
        runs++;
        on3 = false;
      }
      on1 = true;
      break;
    case 'DP':
      o = Math.min(2, 3 - outs);
      if (o === 2) on1 = false;
      if (outs === 0 && on3 && o === 2) {
        runs++;
        on3 = false;
      }
      break;
    default:
      o = 1; // K, KL, LO, FO, PO, BI
  }
  if (outs + o >= 3) runs = 0;
  return { runs, outs: o, bases: { on1, on2, on3 } };
}

export interface SampleData {
  teams: Team[];
  seasons: Season[];
  players: Player[];
  rosterEntries: RosterEntry[];
  games: Game[];
  lineupSlots: LineupSlot[];
  pitchingAppearances: PitchingAppearance[];
  plateAppearances: PlateAppearance[];
  pitches: Pitch[];
  finalScores: Record<string, { ourRuns: number; theirRuns: number }>;
}

export function generateSampleData(ourTeam: Team, seed = 2027): SampleData {
  const r = rng(seed);
  const ts = '2026-12-17T00:00:00.000Z';
  const base = { createdAt: ts, updatedAt: ts };
  let n = 0;
  const id = (kind: string) => `${SAMPLE_PREFIX}${kind}-${(n++).toString(36)}`;

  const out: SampleData = {
    teams: [],
    seasons: [],
    players: [],
    rosterEntries: [],
    games: [],
    lineupSlots: [],
    pitchingAppearances: [],
    plateAppearances: [],
    pitches: [],
    finalScores: {},
  };

  const seasons: Season[] = [
    { ...base, id: id('season'), name: 'Spring 2026 (sample)', startDate: '2026-03-02', endDate: '2026-05-20', teamId: ourTeam.id, isActive: false },
    { ...base, id: id('season'), name: 'Fall 2026 (sample)', startDate: '2026-09-01', endDate: '2026-11-15', teamId: ourTeam.id, isActive: false },
  ];
  out.seasons.push(...seasons);

  const makeTeam = (team: Team, specs: PlayerSpec[]): SimTeam => {
    const st: SimTeam = { team, hitters: [], pitchers: [] };
    for (const spec of specs) {
      const rec: Player = {
        ...base,
        id: id('player'),
        teamId: team.id,
        firstName: spec.first,
        lastName: spec.last,
        number: spec.number,
        bats: spec.bats,
        throws: spec.throws,
        positions: spec.positions,
        active: spec.seasons.includes(1),
        notes: 'Sample data',
      };
      out.players.push(rec);
      for (const si of spec.seasons) {
        out.rosterEntries.push({ ...base, id: id('roster'), teamId: team.id, seasonId: seasons[si].id, playerId: rec.id, number: spec.number });
      }
      const sp = { rec, spec };
      if (spec.hitter) st.hitters.push(sp);
      if (spec.pitcher) st.pitchers.push(sp);
    }
    return st;
  };

  const us = makeTeam(ourTeam, OUR_PLAYERS);
  const opps = opponents(r).map((o) => {
    const team: Team = { ...base, id: id('team'), name: o.name, shortName: o.short, isOurs: false, notes: 'Sample data' };
    out.teams.push(team);
    return makeTeam(team, o.players);
  });

  // Schedule: each season plays every opponent twice, with a few days between.
  const schedule: { season: number; date: string; opp: number; home: boolean }[] = [];
  const addDays = (iso: string, days: number) => {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  seasons.forEach((s, si) => {
    let date = addDays(s.startDate!, 5);
    const order = si === 0 ? [0, 1, 2, 3, 0, 1, 2, 3] : [1, 3, 0, 2, 3, 1, 2, 0];
    order.forEach((opp, i) => {
      schedule.push({ season: si, date, opp, home: i % 2 === 0 });
      date = addDays(date, 4 + Math.floor(r() * 4));
    });
  });

  const ourRotation = us.pitchers.filter((p) => p.spec.pitcher!.stamina >= 70);
  const ourBullpen = us.pitchers;

  schedule.forEach((g, gi) => {
    const opp = opps[g.opp];
    const seasonIdx = g.season;
    const game: Game = {
      ...base,
      id: id('game'),
      seasonId: seasons[seasonIdx].id,
      teamId: ourTeam.id,
      opponentId: opp.team.id,
      date: g.date,
      homeAway: g.home ? 'home' : 'away',
      location: g.home ? 'Home field' : `${opp.team.name} field`,
      inningsScheduled: 7,
      status: 'final',
    };
    out.games.push(game);

    const onRoster = (p: SimPlayer) => p.spec.seasons.includes(seasonIdx);
    const lineupFor = (t: SimTeam): SimPlayer[] => {
      const avail = t.hitters.filter(onRoster);
      // Mostly stable order with an occasional shuffle at the bottom.
      const top = avail.slice(0, 9);
      if (avail.length > 9 && r() < 0.4) top[8] = avail[9 + Math.floor(r() * (avail.length - 9))];
      if (r() < 0.3) [top[5], top[6]] = [top[6], top[5]];
      return top;
    };
    const ourLineup = lineupFor(us);
    const theirLineup = lineupFor(opp);
    for (const [team, lineup] of [[ourTeam, ourLineup], [opp.team, theirLineup]] as const) {
      lineup.forEach((p, i) =>
        out.lineupSlots.push({ ...base, id: id('slot'), gameId: game.id, teamId: team.id, spot: i + 1, playerId: p.rec.id, position: p.spec.positions[0], order: 0 }),
      );
    }

    const ourStarters = ourRotation.filter(onRoster);
    const staffs = {
      [ourTeam.id]: {
        order: [ourStarters[gi % ourStarters.length], ...ourBullpen.filter((p) => onRoster(p) && p !== ourStarters[gi % ourStarters.length])],
      },
      [opp.team.id]: { order: [...opp.pitchers] },
    };

    const sides = {
      [ourTeam.id]: { lineup: ourLineup, next: 0, col: new Map<number, number>() },
      [opp.team.id]: { lineup: theirLineup, next: 0, col: new Map<number, number>() },
    };
    const mound: Record<string, { idx: number; pitches: number; app: PitchingAppearance }> = {};
    const startPitcher = (teamId: string, idx: number, inning: number) => {
      const p = staffs[teamId].order[idx];
      const app: PitchingAppearance = { ...base, id: id('app'), gameId: game.id, teamId, pitcherId: p.rec.id, enteredInning: inning, order: idx };
      out.pitchingAppearances.push(app);
      mound[teamId] = { idx, pitches: 0, app };
    };
    startPitcher(ourTeam.id, 0, 1);
    startPitcher(opp.team.id, 0, 1);

    let ourRuns = 0;
    let theirRuns = 0;
    const awayId = g.home ? opp.team.id : ourTeam.id;
    const homeId = g.home ? ourTeam.id : opp.team.id;

    for (let inning = 1; inning <= 9; inning++) {
      for (const half of ['top', 'bottom'] as const) {
        const battingId = half === 'top' ? awayId : homeId;
        const fieldingId = half === 'top' ? homeId : awayId;
        const homeRuns = () => (homeId === ourTeam.id ? ourRuns : theirRuns);
        const awayRuns = () => (awayId === ourTeam.id ? ourRuns : theirRuns);
        if (half === 'bottom' && inning >= 7 && homeRuns() > awayRuns()) break;
        if (inning > 7 && half === 'top' && homeRuns() !== awayRuns()) break;
        const side = sides[battingId];
        let outs = 0;
        let bases: Bases = { on1: false, on2: false, on3: false };
        const runsBeforeInning = battingId === ourTeam.id ? ourRuns : theirRuns;

        while (outs < 3) {
          // Pitching change: tired, or a rough inning.
          const m = mound[fieldingId];
          const staff = staffs[fieldingId].order;
          const spec = staff[m.idx].spec.pitcher!;
          const runsThisInning = (battingId === ourTeam.id ? ourRuns : theirRuns) - runsBeforeInning;
          if ((m.pitches > spec.stamina + between(r, -8, 8) || runsThisInning >= 4) && m.idx + 1 < staff.length) {
            m.app.leftInning = inning;
            startPitcher(fieldingId, m.idx + 1, inning);
          }
          const pitcherSp = staffs[fieldingId].order[mound[fieldingId].idx];
          const pitcher = pitcherSp.spec.pitcher!;

          const spot = (side.next % 9) + 1;
          const batter = side.lineup[spot - 1];
          const column = (side.col.get(spot) ?? 0) + 1;
          side.col.set(spot, column);
          const hp = batter.spec.hitter!;
          const batterSide: Throws = batter.spec.bats === 'S' ? (pitcherSp.spec.throws === 'R' ? 'L' : 'R') : batter.spec.bats;

          const pa: PlateAppearance = {
            ...base,
            id: id('pa'),
            gameId: game.id,
            battingTeamId: battingId,
            fieldingTeamId: fieldingId,
            inning,
            half,
            batterId: batter.rec.id,
            spot,
            column,
          };
          let balls = 0;
          let strikes = 0;
          let num = 0;
          let result: PAResult | undefined;
          let stolenOut = false;

          while (!result) {
            const mm = mound[fieldingId];
            const fatigue = Math.max(0, (mm.pitches - pitcher.stamina * 0.75) / 40);
            const sit: Situation = { inning, half, ourRuns, theirRuns, outs, ...bases };
            // Intentional walk, rarely, with first base open and a big bat up.
            if (num === 0 && !bases.on1 && (bases.on2 || bases.on3) && outs === 2 && hp.power > 0.75 && r() < 0.25) {
              result = 'IBB';
              break;
            }
            const type = choosePitchType(r, pitcher, balls, strikes);
            const res = choosePitchResult(r, pitcher, hp, type, balls, strikes, fatigue);
            num++;
            mm.pitches++;
            out.pitches.push({
              ...base,
              id: id('pitch'),
              gameId: game.id,
              plateAppearanceId: pa.id,
              pitcherId: pitcherSp.rec.id,
              batterId: batter.rec.id,
              battingTeamId: battingId,
              fieldingTeamId: fieldingId,
              number: num,
              ballsBefore: balls,
              strikesBefore: strikes,
              type,
              result: res,
              spot,
              situation: sit,
              velocity: Math.round(
                pitcher.velo * (type === 'FB' ? 1 : type === '2S' || type === 'CT' ? 0.97 : type === 'CH' || type === 'SP' ? 0.88 : 0.84) - fatigue * 2 + between(r, -1.5, 1.5),
              ),
            });
            if (res === 'B') {
              balls++;
              if (balls === 4) result = 'BB';
            } else if (res === 'HB') result = 'HBP';
            else if (res === 'C' || res === 'S') {
              strikes++;
              if (strikes === 3) {
                if (res === 'S' && !bases.on1 && r() < 0.04) result = 'K_DROP';
                else result = res === 'S' ? 'K' : 'KL';
              }
            } else if (res === 'F') {
              if (strikes < 2) strikes++;
            } else if (res === 'X') {
              const bip = simulateBip(r, hp, batterSide, pitcher, type, sit);
              result = bip.result;
              pa.battedBallType = bip.type;
              pa.hitLocation = bip.location;
              pa.notation = bip.notation;
            }
            // Steals between pitches: the charter updates the scoreboard by hand.
            if (!result && bases.on1 && !bases.on2 && r() < 0.06) {
              if (r() < 0.75) bases = { ...bases, on1: false, on2: true };
              else {
                bases = { ...bases, on1: false };
                outs++;
                if (outs === 3) {
                  result = 'OUT_ON_BASES';
                  stolenOut = true;
                }
              }
            }
          }
          pa.result = result;
          pa.pitcherId = pitcherSp.rec.id;
          pa.endBalls = balls;
          pa.endStrikes = strikes;
          out.plateAppearances.push(pa);

          if (stolenOut) {
            // Same batter leads off next inning with a fresh count: don't advance the order.
            break;
          }
          side.next++;
          const adv = advance(r, bases, result, outs);
          outs += adv.outs;
          bases = adv.bases;
          if (battingId === ourTeam.id) ourRuns += adv.runs;
          else theirRuns += adv.runs;
          // Walk-off ends the game.
          if (half === 'bottom' && inning >= 7 && homeRuns() > awayRuns()) break;
        }
        if (half === 'bottom' && inning >= 7 && homeRuns() > awayRuns()) break;
      }
      const homeRuns = homeId === ourTeam.id ? ourRuns : theirRuns;
      const awayRuns = awayId === ourTeam.id ? ourRuns : theirRuns;
      if (inning >= 7 && homeRuns !== awayRuns) break;
    }
    out.finalScores[game.id] = { ourRuns, theirRuns };
  });

  return out;
}

// ---------------------------------------------------------------------------
// Store helpers
// ---------------------------------------------------------------------------

const SAMPLE_TABLES: TableName[] = [
  'pitches',
  'plateAppearances',
  'pitchingAppearances',
  'lineupSlots',
  'games',
  'rosterEntries',
  'players',
  'seasons',
  'teams',
];

export function hasSampleData(): boolean {
  return getTable('games').some((g) => g.id.startsWith(SAMPLE_PREFIX));
}

/** Add sample teams, players, seasons and 16 charted games to the store. */
export function loadSampleData(ourTeam: Team, setFinalScore?: (gameId: string, s: { ourRuns: number; theirRuns: number }) => void) {
  removeSampleData();
  const data = generateSampleData(ourTeam);
  transact(() => {
    upsert('teams', data.teams);
    upsert('seasons', data.seasons);
    upsert('players', data.players);
    upsert('rosterEntries', data.rosterEntries);
    upsert('games', data.games);
    upsert('lineupSlots', data.lineupSlots);
    upsert('pitchingAppearances', data.pitchingAppearances);
    upsert('plateAppearances', data.plateAppearances);
    upsert('pitches', data.pitches);
    if (setFinalScore) for (const [gid, s] of Object.entries(data.finalScores)) setFinalScore(gid, s);
  });
  return data;
}

export function removeSampleData() {
  transact(() => {
    for (const t of SAMPLE_TABLES) {
      const ids = getTable(t)
        .filter((rec) => rec.id.startsWith(SAMPLE_PREFIX))
        .map((rec) => rec.id);
      if (ids.length) remove(t, ids);
    }
  });
}
