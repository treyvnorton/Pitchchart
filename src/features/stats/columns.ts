import { fmtAvg, fmtPct, type BattingLine, type PitchCounts, type PitchingLine } from '@/stats/metrics';
import type { MixRow } from '@/stats/reports';
import type { PitchTypeCode } from '@/data/types';

import type { Column } from './ui';

/** Columns for a batting line, given how to get the line from a row. */
export function battingCols<R>(get: (r: R) => BattingLine, opts: { compact?: boolean } = {}): Column<R>[] {
  const cols: Column<R>[] = [
    { key: 'PA', title: 'PA', width: 44, render: (r) => get(r).PA },
    { key: 'AB', title: 'AB', width: 44, render: (r) => get(r).AB },
    { key: 'H', title: 'H', width: 40, render: (r) => get(r).H },
    { key: '2B', title: '2B', width: 36, render: (r) => get(r).doubles },
    { key: '3B', title: '3B', width: 36, render: (r) => get(r).triples },
    { key: 'HR', title: 'HR', width: 36, render: (r) => get(r).HR },
    { key: 'BB', title: 'BB', width: 36, render: (r) => get(r).BB },
    { key: 'HBP', title: 'HBP', width: 40, render: (r) => get(r).HBP },
    { key: 'K', title: 'K', width: 36, render: (r) => get(r).K },
    { key: 'AVG', title: 'AVG', width: 50, render: (r) => fmtAvg(get(r).AVG) },
    { key: 'OBP', title: 'OBP', width: 50, render: (r) => fmtAvg(get(r).OBP) },
    { key: 'SLG', title: 'SLG', width: 50, render: (r) => fmtAvg(get(r).SLG) },
    { key: 'OPS', title: 'OPS', width: 54, render: (r) => fmtAvg(get(r).OPS) },
    { key: 'Kp', title: 'K%', width: 44, render: (r) => fmtPct(get(r).Kpct) },
    { key: 'BBp', title: 'BB%', width: 44, render: (r) => fmtPct(get(r).BBpct) },
  ];
  if (opts.compact) return cols.filter((c) => ['PA', 'H', 'BB', 'K', 'AVG', 'OBP', 'SLG', 'Kp'].includes(c.key));
  return cols;
}

export function pitchingCols<R>(get: (r: R) => PitchingLine): Column<R>[] {
  return [
    { key: 'IP', title: 'IP', width: 44, render: (r) => get(r).IP },
    { key: 'BF', title: 'BF', width: 40, render: (r) => get(r).BF },
    { key: 'P', title: 'P', width: 50, render: (r) => get(r).pitches },
    { key: 'Sp', title: 'S%', width: 44, render: (r) => fmtPct(get(r).strikePct) },
    { key: 'H', title: 'H', width: 40, render: (r) => get(r).H },
    { key: 'BB', title: 'BB', width: 36, render: (r) => get(r).BB },
    { key: 'HBP', title: 'HBP', width: 40, render: (r) => get(r).HBP },
    { key: 'K', title: 'K', width: 36, render: (r) => get(r).K },
    { key: 'HR', title: 'HR', width: 36, render: (r) => get(r).HR },
    { key: 'Kp', title: 'K%', width: 44, render: (r) => fmtPct(get(r).Kpct) },
    { key: 'BBp', title: 'BB%', width: 44, render: (r) => fmtPct(get(r).BBpct) },
    { key: 'BAA', title: 'BAA', width: 50, render: (r) => fmtAvg(get(r).AVGagainst) },
    { key: 'WHIP', title: 'WHIP', width: 50, render: (r) => { const v = get(r).WHIP; return v === null ? '—' : v.toFixed(2); } },
    { key: 'PPA', title: 'P/PA', width: 46, render: (r) => { const v = get(r).pitchesPerPA; return v === null ? '—' : v.toFixed(1); } },
  ];
}

export function pitchCountCols<R>(get: (r: R) => PitchCounts, perspective: 'hitter' | 'pitcher'): Column<R>[] {
  return [
    { key: 'n', title: perspective === 'hitter' ? 'Seen' : 'Thrown', width: 54, render: (r) => get(r).pitches },
    { key: 'str', title: 'Strike%', width: 58, render: (r) => fmtPct(get(r).strikePct) },
    { key: 'sw', title: 'Swing%', width: 58, render: (r) => fmtPct(get(r).swingPct) },
    { key: 'wh', title: 'Whiff%', width: 56, render: (r) => fmtPct(get(r).whiffPct), heat: (r) => get(r).whiffPct },
    { key: 'cs', title: 'Called%', width: 58, render: (r) => fmtPct(get(r).calledStrikePct) },
    { key: 'fo', title: 'Foul%', width: 52, render: (r) => fmtPct(get(r).foulPct) },
    { key: 'ip', title: 'InPlay%', width: 60, render: (r) => fmtPct(get(r).inPlayPct) },
    { key: 'csw', title: 'CSW%', width: 52, render: (r) => fmtPct(get(r).cswPct) },
    { key: 'v', title: 'Velo', width: 46, render: (r) => { const v = get(r).avgVelo; return v === null ? '—' : v.toFixed(0); } },
  ];
}

/** Pitch mix grid: one heat-shaded column per pitch type plus the sample size. */
export function mixCols(types: PitchTypeCode[]): Column<MixRow>[] {
  return [
    { key: 'n', title: 'N', width: 50, render: (r) => r.total },
    ...types.map((t) => ({
      key: t,
      title: t,
      width: 50,
      render: (r: MixRow) => (r.total ? fmtPct(r.pct[t]) : '—'),
      heat: (r: MixRow) => r.pct[t],
    })),
  ];
}
