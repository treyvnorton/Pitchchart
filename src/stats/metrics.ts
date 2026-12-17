/**
 * Counting stats and rate stats over enriched rows. Every rate returns null when
 * the denominator is zero so the UI can show "—" instead of a misleading .000.
 */
import type { PARow, PitchRow } from './derive';
import type { BattedBallType, PAResult } from '@/data/types';

export const HIT_RESULTS: PAResult[] = ['1B', '2B', '3B', 'HR'];
const WALKS: PAResult[] = ['BB', 'IBB'];
const STRIKEOUTS: PAResult[] = ['K', 'KL', 'K_DROP'];
/** Not an at-bat. */
const NON_AB: PAResult[] = ['BB', 'IBB', 'HBP', 'SAC', 'SF', 'CI'];
const BASES: Partial<Record<PAResult, number>> = { '1B': 1, '2B': 2, '3B': 3, HR: 4 };

/** Outs credited to the pitcher for a PA result (charted outcomes only). */
export const OUTS_FOR_RESULT: Partial<Record<PAResult, number>> = {
  GO: 1, LO: 1, FO: 1, PO: 1, SAC: 1, SF: 1, DP: 2, FC: 1, K: 1, KL: 1, BI: 1, OUT_ON_BASES: 1,
};

export function rate(n: number, d: number): number | null {
  return d > 0 ? n / d : null;
}

/** A completed plate appearance (TOB means the at-bat was cut off and continues later). */
export function isCompletePA(r: PARow): boolean {
  return !!r.result && r.result !== 'OUT_ON_BASES';
}

export interface BattingLine {
  PA: number;
  AB: number;
  H: number;
  singles: number;
  doubles: number;
  triples: number;
  HR: number;
  BB: number;
  IBB: number;
  HBP: number;
  K: number;
  KL: number;
  SAC: number;
  SF: number;
  ROE: number;
  FC: number;
  TB: number;
  AVG: number | null;
  OBP: number | null;
  SLG: number | null;
  OPS: number | null;
  Kpct: number | null;
  BBpct: number | null;
}

export function battingLine(rows: PARow[]): BattingLine {
  const pas = rows.filter(isCompletePA);
  const c = (rs: PAResult[]) => pas.filter((r) => rs.includes(r.result!)).length;
  const PA = pas.length;
  const AB = PA - c(NON_AB);
  const singles = c(['1B']);
  const doubles = c(['2B']);
  const triples = c(['3B']);
  const HR = c(['HR']);
  const H = singles + doubles + triples + HR;
  const BB = c(WALKS);
  const HBP = c(['HBP']);
  const SF = c(['SF']);
  const K = c(STRIKEOUTS);
  const TB = pas.reduce((t, r) => t + (BASES[r.result!] ?? 0), 0);
  const AVG = rate(H, AB);
  const OBP = rate(H + BB + HBP, AB + BB + HBP + SF);
  const SLG = rate(TB, AB);
  return {
    PA,
    AB,
    H,
    singles,
    doubles,
    triples,
    HR,
    BB,
    IBB: c(['IBB']),
    HBP,
    K,
    KL: c(['KL']),
    SAC: c(['SAC']),
    SF,
    ROE: c(['E']),
    FC: c(['FC']),
    TB,
    AVG,
    OBP,
    SLG,
    OPS: OBP !== null && SLG !== null ? OBP + SLG : null,
    Kpct: rate(K, PA),
    BBpct: rate(BB, PA),
  };
}

export interface PitchCounts {
  pitches: number;
  strikes: number; // called + swinging + foul + in play
  balls: number; // balls + HBP
  calledStrikes: number;
  swingingStrikes: number;
  fouls: number;
  inPlay: number;
  swings: number;
  hbp: number;
  strikePct: number | null;
  swingPct: number | null;
  /** Swinging strikes per swing. */
  whiffPct: number | null;
  /** Called strikes per pitch. */
  calledStrikePct: number | null;
  /** Fouls per pitch. */
  foulPct: number | null;
  /** Balls in play per pitch. */
  inPlayPct: number | null;
  /** Called strikes + whiffs per pitch (CSW). */
  cswPct: number | null;
  avgVelo: number | null;
}

export function pitchCounts(rows: PitchRow[]): PitchCounts {
  let calledStrikes = 0,
    swingingStrikes = 0,
    fouls = 0,
    inPlay = 0,
    ballsOnly = 0,
    hbp = 0,
    veloSum = 0,
    veloN = 0;
  for (const r of rows) {
    switch (r.pitch.result) {
      case 'C':
        calledStrikes++;
        break;
      case 'S':
        swingingStrikes++;
        break;
      case 'F':
        fouls++;
        break;
      case 'X':
        inPlay++;
        break;
      case 'B':
        ballsOnly++;
        break;
      case 'HB':
        hbp++;
        break;
    }
    if (r.pitch.velocity) {
      veloSum += r.pitch.velocity;
      veloN++;
    }
  }
  const pitches = rows.length;
  const strikes = calledStrikes + swingingStrikes + fouls + inPlay;
  const swings = swingingStrikes + fouls + inPlay;
  return {
    pitches,
    strikes,
    balls: ballsOnly + hbp,
    calledStrikes,
    swingingStrikes,
    fouls,
    inPlay,
    swings,
    hbp,
    strikePct: rate(strikes, pitches),
    swingPct: rate(swings, pitches),
    whiffPct: rate(swingingStrikes, swings),
    calledStrikePct: rate(calledStrikes, pitches),
    foulPct: rate(fouls, pitches),
    inPlayPct: rate(inPlay, pitches),
    cswPct: rate(calledStrikes + swingingStrikes, pitches),
    avgVelo: veloN ? veloSum / veloN : null,
  };
}

export interface PitchingLine {
  BF: number;
  outs: number;
  IP: string; // baseball notation, e.g. "4.2"
  H: number;
  doubles: number;
  triples: number;
  HR: number;
  BB: number;
  HBP: number;
  K: number;
  pitches: number;
  strikes: number;
  strikePct: number | null;
  pitchesPerPA: number | null;
  AVGagainst: number | null;
  OBPagainst: number | null;
  Kpct: number | null;
  BBpct: number | null;
  WHIP: number | null;
}

export function formatIP(outs: number): string {
  return `${Math.floor(outs / 3)}.${outs % 3}`;
}

/**
 * @param paRows PAs credited to the pitcher(s) (result goes to whoever finished the PA)
 * @param pitchRows pitches thrown by the pitcher(s) (each pitch to whoever threw it)
 */
export function pitchingLine(paRows: PARow[], pitchRows: PitchRow[]): PitchingLine {
  const b = battingLine(paRows);
  const outs = paRows.reduce((t, r) => t + (r.result ? OUTS_FOR_RESULT[r.result] ?? 0 : 0), 0);
  const pc = pitchCounts(pitchRows);
  return {
    BF: b.PA,
    outs,
    IP: formatIP(outs),
    H: b.H,
    doubles: b.doubles,
    triples: b.triples,
    HR: b.HR,
    BB: b.BB,
    HBP: b.HBP,
    K: b.K,
    pitches: pc.pitches,
    strikes: pc.strikes,
    strikePct: pc.strikePct,
    pitchesPerPA: rate(pc.pitches, b.PA),
    AVGagainst: b.AVG,
    OBPagainst: b.OBP,
    Kpct: b.Kpct,
    BBpct: b.BBpct,
    WHIP: rate((b.H + b.BB) * 3, outs),
  };
}

export const BATTED_BALL_TYPES: BattedBallType[] = ['bunt', 'ground', 'line', 'fly'];
export const BATTED_BALL_LABELS: Record<BattedBallType, string> = {
  bunt: 'Bunt',
  ground: 'Ground ball',
  line: 'Line drive',
  fly: 'Fly ball',
};

export interface BattedBallMix {
  total: number;
  counts: Record<BattedBallType, number>;
  pct: Record<BattedBallType, number | null>;
  /** Hits per ball in play for each type. */
  hitRate: Record<BattedBallType, number | null>;
}

export function battedBallMix(rows: PARow[]): BattedBallMix {
  const bip = rows.filter((r) => r.pa.battedBallType);
  const counts = { bunt: 0, ground: 0, line: 0, fly: 0 } as Record<BattedBallType, number>;
  const hits = { ...counts };
  for (const r of bip) {
    counts[r.pa.battedBallType!]++;
    if (HIT_RESULTS.includes(r.result!)) hits[r.pa.battedBallType!]++;
  }
  const pct = {} as BattedBallMix['pct'];
  const hitRate = {} as BattedBallMix['hitRate'];
  for (const t of BATTED_BALL_TYPES) {
    pct[t] = rate(counts[t], bip.length);
    hitRate[t] = rate(hits[t], counts[t]);
  }
  return { total: bip.length, counts, pct, hitRate };
}

export function fmtAvg(v: number | null): string {
  if (v === null) return '—';
  const s = v.toFixed(3);
  return s.startsWith('0') ? s.slice(1) : s;
}

export function fmtPct(v: number | null, digits = 0): string {
  return v === null ? '—' : `${(v * 100).toFixed(digits)}%`;
}
