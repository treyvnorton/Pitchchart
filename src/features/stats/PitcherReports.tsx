/**
 * Pitcher reports (spec: Stats and reports > Pitcher reports). Works for one
 * pitcher or a whole staff, ours or an opponent's.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { DerivedData, PARow, PitchRow } from '@/stats/derive';
import { BATTED_BALL_LABELS, BATTED_BALL_TYPES, fmtAvg, fmtPct, pitchingLine } from '@/stats/metrics';
import {
  MIX_DIMENSION_LABELS,
  type MixDimension,
  pitchMixBy,
  pitchMixByCount,
  pitchResultsByType,
  resultsByCount,
  sprayChart,
  strikeRate,
  usedPitchTypes,
  workload,
} from '@/stats/reports';

import { battingCols, mixCols, pitchCountCols, pitchingCols } from './columns';
import { PITCH_TYPE_LABEL } from './labels';
import { SprayChart } from './SprayChart';
import { ChipRow, Empty, Note, SectionTitle, StatTable, StatTiles } from './ui';

export type PitcherView = 'overview' | 'mixCount' | 'mixSituation' | 'strikes' | 'results' | 'workload' | 'allowed';

export const PITCHER_VIEWS: { value: PitcherView; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'mixCount', label: 'Pitch mix by count' },
  { value: 'mixSituation', label: 'Mix by situation' },
  { value: 'strikes', label: 'Strike rate' },
  { value: 'results', label: 'Pitch results' },
  { value: 'workload', label: 'Workload' },
  { value: 'allowed', label: 'Results allowed' },
];

export function PitcherReports({
  d,
  teamId,
  pas,
  pitches,
  view: controlledView,
  showViewPicker = true,
}: {
  d: DerivedData;
  teamId: string;
  pas: PARow[];
  pitches: PitchRow[];
  view?: PitcherView;
  showViewPicker?: boolean;
}) {
  const [ownView, setView] = useState<PitcherView>('overview');
  const view = controlledView ?? ownView;
  return (
    <View>
      {showViewPicker && <ChipRow value={view} options={PITCHER_VIEWS} onChange={setView} />}
      {pitches.length === 0 ? (
        <Empty text="No pitches match these filters." />
      ) : view === 'overview' ? (
        <Overview pas={pas} pitches={pitches} />
      ) : view === 'mixCount' ? (
        <MixByCount pitches={pitches} />
      ) : view === 'mixSituation' ? (
        <MixBySituation pitches={pitches} />
      ) : view === 'strikes' ? (
        <Strikes pas={pas} pitches={pitches} />
      ) : view === 'results' ? (
        <Results pas={pas} pitches={pitches} />
      ) : view === 'workload' ? (
        <Workload d={d} teamId={teamId} pas={pas} pitches={pitches} />
      ) : (
        <Allowed pas={pas} pitches={pitches} />
      )}
    </View>
  );
}

function Overview({ pas, pitches }: { pas: PARow[]; pitches: PitchRow[] }) {
  const line = useMemo(() => pitchingLine(pas, pitches), [pas, pitches]);
  const sr = useMemo(() => strikeRate(pitches, pas), [pitches, pas]);
  const mix = useMemo(() => pitchMixByCount(pitches), [pitches]);
  const types = useMemo(() => usedPitchTypes(pitches), [pitches]);
  return (
    <View>
      <StatTiles
        items={[
          { label: 'IP', value: line.IP },
          { label: 'Pitches', value: String(line.pitches) },
          { label: 'Strike%', value: fmtPct(line.strikePct) },
          { label: '1st-pitch strike%', value: fmtPct(sr.firstPitch.strikePct) },
          { label: 'K%', value: fmtPct(line.Kpct) },
          { label: 'BB%', value: fmtPct(line.BBpct) },
          { label: 'BAA', value: fmtAvg(line.AVGagainst) },
          { label: 'P/PA', value: line.pitchesPerPA === null ? '—' : line.pitchesPerPA.toFixed(1) },
        ]}
      />
      <SectionTitle sub="Percent of each pitch type, by count group (pitcher's side)">Pitch tendencies</SectionTitle>
      <StatTable
        rows={[mix.overall, ...mix.groups]}
        rowKey={(r) => r.key}
        label={(r) => r.label}
        labelTitle="Count"
        labelWidth={120}
        columns={mixCols(types)}
        dimRow={(r) => r.total < 8}
      />
    </View>
  );
}

function MixByCount({ pitches }: { pitches: PitchRow[] }) {
  const mix = useMemo(() => pitchMixByCount(pitches), [pitches]);
  const types = useMemo(() => usedPitchTypes(pitches), [pitches]);
  return (
    <View>
      <SectionTitle sub="What gets thrown in each of the 12 counts. Darker = more often.">Pitch mix by count</SectionTitle>
      <StatTable
        rows={[mix.overall, ...mix.counts]}
        rowKey={(r) => r.key}
        label={(r) => r.label}
        labelTitle="Count"
        labelWidth={84}
        columns={mixCols(types)}
        dimRow={(r) => r.total < 6}
      />
      <SectionTitle>Count groups</SectionTitle>
      <StatTable
        rows={mix.groups}
        rowKey={(r) => r.key}
        label={(r) => r.label}
        labelTitle="Count"
        labelWidth={120}
        columns={mixCols(types)}
        dimRow={(r) => r.total < 6}
      />
      <Note>Faded rows have fewer than 6 pitches.</Note>
    </View>
  );
}

const DIMENSIONS: MixDimension[] = ['runners', 'outs', 'lineupSpot', 'batterSide', 'timesThrough', 'inning', 'score'];

function MixBySituation({ pitches }: { pitches: PitchRow[] }) {
  const [dim, setDim] = useState<MixDimension>('runners');
  const rows = useMemo(() => pitchMixBy(pitches, dim), [pitches, dim]);
  const types = useMemo(() => usedPitchTypes(pitches), [pitches]);
  return (
    <View>
      <ChipRow value={dim} options={DIMENSIONS.map((x) => ({ value: x, label: MIX_DIMENSION_LABELS[x] }))} onChange={setDim} />
      <StatTable
        rows={rows}
        rowKey={(r) => r.key}
        label={(r) => r.label}
        labelTitle={MIX_DIMENSION_LABELS[dim]}
        labelWidth={150}
        columns={mixCols(types)}
        dimRow={(r) => r.total < 6}
      />
    </View>
  );
}

function Strikes({ pas, pitches }: { pas: PARow[]; pitches: PitchRow[] }) {
  const sr = useMemo(() => strikeRate(pitches, pas), [pitches, pas]);
  return (
    <View>
      <StatTiles
        items={[
          { label: 'Strike%', value: fmtPct(sr.overall.strikePct) },
          { label: '1st-pitch strike%', value: fmtPct(sr.firstPitch.strikePct) },
          { label: 'Wins the 1-1', value: fmtPct(sr.won11) },
        ]}
      />
      <SectionTitle>Strike rate by pitch type</SectionTitle>
      <StatTable
        rows={sr.byType}
        rowKey={(r) => r.pitchType}
        label={(r) => `${r.pitchType} ${PITCH_TYPE_LABEL[r.pitchType]}`}
        labelTitle="Pitch"
        labelWidth={130}
        columns={[
          { key: 'n', title: 'Thrown', width: 56, render: (r) => r.counts.pitches },
          { key: 's', title: 'Strike%', width: 60, render: (r) => fmtPct(r.counts.strikePct), heat: (r) => r.counts.strikePct },
        ]}
      />
      <SectionTitle sub="First pitch of each PA">First-pitch strikes by type</SectionTitle>
      <StatTable
        rows={sr.firstPitchByType}
        rowKey={(r) => r.pitchType}
        label={(r) => `${r.pitchType} ${PITCH_TYPE_LABEL[r.pitchType]}`}
        labelTitle="Pitch"
        labelWidth={130}
        columns={[
          { key: 'n', title: 'Thrown', width: 56, render: (r) => r.counts.pitches },
          { key: 's', title: 'Strike%', width: 60, render: (r) => fmtPct(r.counts.strikePct), heat: (r) => r.counts.strikePct },
        ]}
      />
      <SectionTitle sub="How PAs end after getting to 0-2 or falling to 3-0">0-2 and 3-0 outcomes</SectionTitle>
      <StatTable
        rows={[
          { key: '0-2', label: `Reached 0-2 (${sr.reached02.pas})`, line: sr.reached02.line },
          { key: '3-0', label: `Reached 3-0 (${sr.reached30.pas})`, line: sr.reached30.line },
        ]}
        rowKey={(r) => r.key}
        label={(r) => r.label}
        labelTitle="Count"
        labelWidth={140}
        columns={battingCols((r: { line: typeof sr.reached02.line }) => r.line, { compact: true })}
      />
    </View>
  );
}

function Results({ pas, pitches }: { pas: PARow[]; pitches: PitchRow[] }) {
  const rows = useMemo(() => pitchResultsByType(pitches, pas), [pitches, pas]);
  return (
    <View>
      <SectionTitle sub="Whiff is per swing; called, foul and in-play are per pitch">Results by pitch type</SectionTitle>
      <StatTable
        rows={rows}
        rowKey={(r) => r.pitchType}
        label={(r) => `${r.pitchType} ${PITCH_TYPE_LABEL[r.pitchType]}`}
        labelTitle="Pitch"
        labelWidth={130}
        columns={[
          { key: 'use', title: 'Usage', width: 52, render: (r) => fmtPct(r.usagePct) },
          ...pitchCountCols((r: (typeof rows)[number]) => r.counts, 'pitcher'),
        ]}
      />
    </View>
  );
}

function Workload({ d, teamId, pas, pitches }: { d: DerivedData; teamId: string; pas: PARow[]; pitches: PitchRow[] }) {
  const w = useMemo(() => workload(d, pitches, pas, teamId), [d, pitches, pas, teamId]);
  const maxInnings = Math.max(0, ...w.games.flatMap((g) => g.byInning.map((i) => i.inning)));
  const innings = Array.from({ length: maxInnings }, (_, i) => i + 1);
  return (
    <View>
      <StatTiles
        items={[
          { label: 'Games', value: String(w.games.length) },
          { label: 'Pitches', value: String(w.totals.pitches) },
          { label: 'Per game', value: w.avgPitchesPerGame === null ? '—' : w.avgPitchesPerGame.toFixed(0) },
          { label: 'Max', value: String(w.maxPitches) },
          { label: 'P/PA', value: w.totals.pitchesPerPA === null ? '—' : w.totals.pitchesPerPA.toFixed(1) },
        ]}
      />
      <SectionTitle sub="Tap a game for its full report">By game</SectionTitle>
      <StatTable
        rows={w.games}
        rowKey={(r) => r.gameId}
        label={(r) => `${r.date.slice(5)} ${r.opponent}`}
        labelTitle="Game"
        labelWidth={100}
        onPressRow={(r) => router.push(`/stats/game/${r.gameId}`)}
        columns={pitchingCols((r: (typeof w.games)[number]) => r.line).slice(0, 9)}
      />
      <SectionTitle sub="Pitches thrown in each inning">Pitches by inning</SectionTitle>
      <StatTable
        rows={w.games}
        rowKey={(r) => r.gameId}
        label={(r) => `${r.date.slice(5)} ${r.opponent}`}
        labelTitle="Game"
        labelWidth={100}
        columns={innings.map((i) => ({
          key: String(i),
          title: String(i),
          width: 36,
          render: (r: (typeof w.games)[number]) => r.byInning.find((x) => x.inning === i)?.pitches ?? '',
          heat: (r: (typeof w.games)[number]) => {
            const v = r.byInning.find((x) => x.inning === i)?.pitches;
            return v ? Math.min(1, v / 30) : null;
          },
        }))}
      />
    </View>
  );
}

function Allowed({ pas, pitches }: { pas: PARow[]; pitches: PitchRow[] }) {
  const counts = useMemo(() => resultsByCount(pas), [pas]);
  const byType = useMemo(() => pitchResultsByType(pitches, pas), [pitches, pas]);
  const spray = useMemo(() => sprayChart(pas), [pas]);
  return (
    <View>
      <SectionTitle sub="Results after reaching each count group">By count</SectionTitle>
      <StatTable
        rows={counts.groups}
        rowKey={(r) => r.key}
        label={(r) => r.label}
        labelTitle="Count"
        labelWidth={120}
        columns={battingCols((r: (typeof counts.groups)[number]) => r.line, { compact: true })}
      />
      <SectionTitle sub="PAs that ended on each pitch type">By pitch type</SectionTitle>
      <StatTable
        rows={byType}
        rowKey={(r) => r.pitchType}
        label={(r) => r.pitchType}
        labelTitle="Pitch"
        labelWidth={60}
        columns={battingCols((r: (typeof byType)[number]) => r.allowed, { compact: true })}
      />
      <SectionTitle sub="Share of balls in play that ended on each pitch">Batted ball type by pitch</SectionTitle>
      <StatTable
        rows={byType}
        rowKey={(r) => r.pitchType}
        label={(r) => r.pitchType}
        labelTitle="Pitch"
        labelWidth={60}
        columns={[
          { key: 'n', title: 'BIP', width: 44, render: (r) => r.mix.total },
          ...BATTED_BALL_TYPES.map((t) => ({
            key: t,
            title: BATTED_BALL_LABELS[t].split(' ')[0],
            width: 60,
            render: (r: (typeof byType)[number]) => fmtPct(r.mix.pct[t]),
            heat: (r: (typeof byType)[number]) => r.mix.pct[t],
          })),
        ]}
      />
      <SectionTitle>Spray chart of balls in play</SectionTitle>
      {spray.points.length ? <SprayChart points={spray.points} /> : <Empty text="No balls in play." />}
    </View>
  );
}
