import type { BattedBallType, PAResult, PitchResult, PitchType, PitchTypeCode } from './types';

export const DEFAULT_PITCH_TYPES: PitchType[] = [
  { code: 'FB', name: 'Fastball', active: true },
  { code: '2S', name: 'Two-seam', active: true },
  { code: 'CT', name: 'Cutter', active: true },
  { code: 'CB', name: 'Curveball', active: true },
  { code: 'SL', name: 'Slider', active: true },
  { code: 'CH', name: 'Changeup', active: true },
  { code: 'SP', name: 'Splitter', active: true },
  { code: 'KN', name: 'Knuckleball', active: true },
  { code: 'OT', name: 'Other', active: true },
];

export const PITCH_TYPE_CODES: PitchTypeCode[] = DEFAULT_PITCH_TYPES.map((p) => p.code);

export const PITCH_RESULT_LABELS: Record<PitchResult, string> = {
  B: 'Ball',
  C: 'Called strike',
  S: 'Swinging strike',
  F: 'Foul',
  X: 'In play',
  HB: 'Hit by pitch',
};

export const BATTED_BALL_LABELS: Record<BattedBallType, string> = {
  bunt: 'Bunt',
  ground: 'Ground ball',
  line: 'Line drive',
  fly: 'Fly ball',
};

/** Short text for the RESULT box (KL is drawn as a backwards K by the chart). */
export const PA_RESULT_SHORT: Record<PAResult, string> = {
  K: 'K',
  KL: 'Ꞁ',
  K_DROP: 'K-WP',
  BB: 'BB',
  IBB: 'IBB',
  HBP: 'HBP',
  '1B': '1B',
  '2B': '2B',
  '3B': '3B',
  HR: 'HR',
  GO: 'GO',
  LO: 'LO',
  FO: 'FO',
  PO: 'PO',
  SAC: 'SAC',
  SF: 'SF',
  DP: 'DP',
  E: 'E',
  FC: 'FC',
  CI: 'CI',
  BI: 'BI',
  OUT_ON_BASES: '3rd out',
};

export const PA_RESULT_LABELS: Record<PAResult, string> = {
  K: 'Strikeout swinging',
  KL: 'Strikeout looking',
  K_DROP: 'Dropped third strike (batter reaches)',
  BB: 'Walk',
  IBB: 'Intentional walk',
  HBP: 'Hit by pitch',
  '1B': 'Single',
  '2B': 'Double',
  '3B': 'Triple',
  HR: 'Home run',
  GO: 'Groundout',
  LO: 'Lineout',
  FO: 'Flyout',
  PO: 'Popout',
  SAC: 'Sacrifice bunt',
  SF: 'Sacrifice fly',
  DP: 'Double play',
  E: 'Error',
  FC: "Fielder's choice",
  CI: "Catcher's interference",
  BI: "Batter's interference",
  OUT_ON_BASES: 'Third out on the bases',
};

// Stat helpers shared by the chart and stats --------------------------------

export const isStrikeResult = (r: PitchResult) => r === 'C' || r === 'S' || r === 'F' || r === 'X';
export const isBallResult = (r: PitchResult) => r === 'B' || r === 'HB';
export const isSwing = (r: PitchResult) => r === 'S' || r === 'F' || r === 'X';

export const HIT_RESULTS: PAResult[] = ['1B', '2B', '3B', 'HR'];
export const STRIKEOUT_RESULTS: PAResult[] = ['K', 'KL', 'K_DROP'];
export const WALK_RESULTS: PAResult[] = ['BB', 'IBB'];
/** Results that do not count as an official at-bat. */
export const NON_AB_RESULTS: PAResult[] = ['BB', 'IBB', 'HBP', 'SAC', 'SF', 'CI', 'OUT_ON_BASES'];
/** Results that are not a completed plate appearance at all. */
export const NON_PA_RESULTS: PAResult[] = ['OUT_ON_BASES'];
