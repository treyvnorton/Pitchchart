/**
 * Hitter reports (spec: Stats and reports > Hitter reports). Works for one
 * player or a whole team's hitters, our players and opponents alike.
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { PARow, PitchRow } from '@/stats/derive';
import { BATTED_BALL_LABELS, BATTED_BALL_TYPES, battingLine, fmtAvg, fmtPct } from '@/stats/metrics';
import {
  byLineupSpot,
  type CountLineRow,
  hitterByPitchType,
  resultsByCount,
  situational,
  sprayChart,
  swingDecisions,
} from '@/stats/reports';
import { PITCH_TYPE_LABEL } from './labels';

import { battingCols, pitchCountCols } from './columns';
import { SprayChart } from './SprayChart';
import { ChipRow, Empty, Note, SectionTitle, StatTable, StatTiles } from './ui';

export type HitterView = 'overview' | 'count' | 'pitchType' | 'swing' | 'spray' | 'situational';

export const HITTER_VIEWS: { value: HitterView; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'count', label: 'By count' },
  { value: 'pitchType', label: 'By pitch type' },
  { value: 'swing', label: 'Swing decisions' },
  { value: 'spray', label: 'Spray chart' },
  { value: 'situational', label: 'Situational' },
];

const SMALL = 5;

export function HitterReports({
  pas,
  pitches,
  view: controlledView,
  showViewPicker = true,
}: {
  pas: PARow[];
  pitches: PitchRow[];
  view?: HitterView;
  showViewPicker?: boolean;
}) {
  const [ownView, setView] = useState<HitterView>('overview');
  const view = controlledView ?? ownView;
  const hasData = pas.length > 0;
  return (
    <View>
      {showViewPicker && <ChipRow value={view} options={HITTER_VIEWS} onChange={setView} />}
      {!hasData ? (
        <Empty text="No plate appearances match these filters." />
      ) : view === 'overview' ? (
        <HitterOverview pas={pas} pitches={pitches} />
      ) : view === 'count' ? (
        <ByCount pas={pas} />
      ) : view === 'pitchType' ? (
        <ByPitchType pas={pas} pitches={pitches} />
      ) : view === 'swing' ? (
        <Swing pas={pas} pitches={pitches} />
      ) : view === 'spray' ? (
        <Spray pas={pas} />
      ) : (
        <Situational pas={pas} />
      )}
    </View>
  );
}

function lineTable(rows: CountLineRow[], labelTitle: string, compact = false) {
  return (
    <StatTable
      rows={rows}
      rowKey={(r) => r.key}
      label={(r) => r.label}
      labelTitle={labelTitle}
      labelWidth={compact ? 64 : 150}
      columns={battingCols((r: CountLineRow) => r.line)}
      dimRow={(r) => r.line.PA < SMALL}
    />
  );
}

function HitterOverview({ pas, pitches }: { pas: PARow[]; pitches: PitchRow[] }) {
  const line = useMemo(() => battingLine(pas), [pas]);
  const counts = useMemo(() => resultsByCount(pas), [pas]);
  const sd = useMemo(() => swingDecisions(pitches, pas), [pitches, pas]);
  const spray = useMemo(() => sprayChart(pas), [pas]);
  return (
    <View>
      <StatTiles
        items={[
          { label: 'PA', value: String(line.PA) },
          { label: 'AVG', value: fmtAvg(line.AVG) },
          { label: 'OBP', value: fmtAvg(line.OBP) },
          { label: 'SLG', value: fmtAvg(line.SLG) },
          { label: 'K%', value: fmtPct(line.Kpct) },
          { label: 'BB%', value: fmtPct(line.BBpct) },
          { label: '1st-pitch swing', value: fmtPct(sd.firstPitchSwingPct) },
          { label: '2-strike K%', value: fmtPct(sd.twoStrike.line.Kpct) },
        ]}
      />
      <SectionTitle sub="Results after reaching each kind of count">Count groups</SectionTitle>
      {lineTable(counts.groups, 'Count')}
      <SectionTitle sub="Share of balls in play, and hit rate on each">Batted balls</SectionTitle>
      <StatTable
        rows={BATTED_BALL_TYPES}
        rowKey={(t) => t}
        label={(t) => BATTED_BALL_LABELS[t]}
        labelTitle="Type"
        columns={[
          { key: 'n', title: 'BIP', width: 44, render: (t) => spray.mix.counts[t] },
          { key: 'p', title: 'Share', width: 56, render: (t) => fmtPct(spray.mix.pct[t]), heat: (t) => spray.mix.pct[t] },
          { key: 'h', title: 'Hit rate', width: 64, render: (t) => fmtAvg(spray.mix.hitRate[t]) },
        ]}
      />
    </View>
  );
}

function ByCount({ pas }: { pas: PARow[] }) {
  const counts = useMemo(() => resultsByCount(pas), [pas]);
  return (
    <View>
      <Note>Each PA counts in every count it passed through, so 0-0 is every PA.</Note>
      <SectionTitle>All 12 counts</SectionTitle>
      {lineTable(counts.counts, 'Count', true)}
      <SectionTitle>Count groups</SectionTitle>
      {lineTable(counts.groups, 'Count')}
    </View>
  );
}

function ByPitchType({ pas, pitches }: { pas: PARow[]; pitches: PitchRow[] }) {
  const rows = useMemo(() => hitterByPitchType(pitches, pas), [pitches, pas]);
  return (
    <View>
      <SectionTitle sub="Every pitch seen of each type">Approach by pitch type</SectionTitle>
      <StatTable
        rows={rows}
        rowKey={(r) => r.pitchType}
        label={(r) => `${r.pitchType} ${PITCH_TYPE_LABEL[r.pitchType]}`}
        labelTitle="Pitch"
        labelWidth={130}
        columns={[
          { key: 'share', title: 'Seen%', width: 54, render: (r) => fmtPct(r.seenPct) },
          ...pitchCountCols((r: (typeof rows)[number]) => r.counts, 'hitter').filter((c) => c.key !== 'str' && c.key !== 'v'),
        ]}
        dimRow={(r) => r.seen < 8}
      />
      <SectionTitle sub="PAs that ended on each pitch type">Results by pitch type</SectionTitle>
      <StatTable
        rows={rows}
        rowKey={(r) => r.pitchType}
        label={(r) => r.pitchType}
        labelTitle="Pitch"
        labelWidth={60}
        columns={battingCols((r: (typeof rows)[number]) => r.line, { compact: true })}
        dimRow={(r) => r.line.PA < SMALL}
      />
    </View>
  );
}

function Swing({ pas, pitches }: { pas: PARow[]; pitches: PitchRow[] }) {
  const sd = useMemo(() => swingDecisions(pitches, pas), [pitches, pas]);
  return (
    <View>
      <StatTiles
        items={[
          { label: '1st-pitch swing', value: fmtPct(sd.firstPitchSwingPct) },
          { label: 'Swing when ahead', value: fmtPct(sd.hittersCountSwingPct) },
          { label: 'Swing when behind', value: fmtPct(sd.behindSwingPct) },
          { label: '2-strike whiff', value: fmtPct(sd.twoStrike.whiffPct) },
        ]}
      />
      <SectionTitle sub="Swing, whiff (per swing) and foul (per pitch) rates in each count">By count</SectionTitle>
      <StatTable
        rows={sd.byCount}
        rowKey={(r) => r.count}
        label={(r) => r.count}
        labelTitle="Count"
        labelWidth={64}
        columns={[
          { key: 'n', title: 'Pitches', width: 60, render: (r) => r.pitches },
          { key: 'sw', title: 'Swing%', width: 60, render: (r) => fmtPct(r.swingPct), heat: (r) => r.swingPct },
          { key: 'wh', title: 'Whiff%', width: 60, render: (r) => fmtPct(r.whiffPct), heat: (r) => r.whiffPct },
          { key: 'fo', title: 'Foul%', width: 56, render: (r) => fmtPct(r.foulPct) },
        ]}
        dimRow={(r) => r.pitches < 5}
      />
      <SectionTitle sub="Every PA that reached two strikes">Two-strike approach</SectionTitle>
      <StatTiles
        items={[
          { label: '2-strike PAs', value: String(sd.twoStrike.pas) },
          { label: 'AVG', value: fmtAvg(sd.twoStrike.line.AVG) },
          { label: 'K%', value: fmtPct(sd.twoStrike.line.Kpct) },
          { label: 'Swing%', value: fmtPct(sd.twoStrike.swingPct) },
          { label: 'Foul%', value: fmtPct(sd.twoStrike.foulPct) },
          { label: 'Pitches / PA', value: sd.twoStrike.pitchesPerPA === null ? '—' : sd.twoStrike.pitchesPerPA.toFixed(1) },
        ]}
      />
      <Note>
        True chase rate needs pitch location in the zone, which is an open question in the spec. Until then, swing
        rate when behind (0-1, 0-2, 1-2) stands in for it.
      </Note>
    </View>
  );
}

function Spray({ pas }: { pas: PARow[] }) {
  const spray = useMemo(() => sprayChart(pas), [pas]);
  if (spray.points.length === 0) return <Empty text="No balls in play with a location." />;
  return (
    <View>
      <SprayChart points={spray.points} />
      <SectionTitle>Batted ball mix</SectionTitle>
      <StatTiles
        items={BATTED_BALL_TYPES.map((t) => ({ label: BATTED_BALL_LABELS[t], value: fmtPct(spray.mix.pct[t]) }))}
      />
      <Note>Use Filters above to narrow the chart to a pitch type or count.</Note>
    </View>
  );
}

function Situational({ pas }: { pas: PARow[] }) {
  const sit = useMemo(() => situational(pas), [pas]);
  const spots = useMemo(() => byLineupSpot(pas), [pas]);
  return (
    <View>
      <SectionTitle sub="Situation when the PA ended, from the scoreboard">Situations</SectionTitle>
      {lineTable(sit, 'Situation')}
      <SectionTitle>By lineup spot</SectionTitle>
      {lineTable(spots, 'Spot')}
    </View>
  );
}
