/**
 * The bullpen report: its own report, apart from game and scrimmage stats,
 * since a bullpen has no hitter, count or game situation. Strike % and pitch
 * mix by pitch type, and how they move session to session.
 * With a pitcherId it is that pitcher's report; without, the whole staff.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { playerName } from '@/data/repo';
import { useSettings, useTable } from '@/data/store';
import type { Id, PitchTypeCode } from '@/data/types';
import { Chip, type Column, Empty, SectionTitle, StatTable, StatTiles } from '@/features/stats/ui';
import { useSeasons } from '@/features/teams/hooks';
import {
  bullpenByPitcher,
  bullpenSummary,
  bullpenTrend,
  type BullpenTypeLine,
  fmtPct,
  pitchesForBullpens,
} from '@/stats/bullpen';
import { useAccess } from '@/sync/access';

const heat = (v: number | null) => (v == null ? null : v);

export function BullpenReportView({ pitcherId }: { pitcherId?: Id }) {
  const access = useAccess();
  const bullpens = useTable('bullpens');
  const allPitches = useTable('bullpenPitches');
  const players = useTable('players');
  const seasons = useSeasons();
  const { pitchTypes } = useSettings();
  const [seasonIds, setSeasonIds] = useState<Id[]>([]);
  const [trendType, setTrendType] = useState<PitchTypeCode | 'all'>('all');

  const usedSeasons = useMemo(() => {
    const used = new Set(bullpens.map((b) => b.seasonId));
    return seasons.filter((s) => used.has(s.id)).reverse();
  }, [bullpens, seasons]);

  const shown = useMemo(
    () =>
      bullpens.filter(
        (b) =>
          (!pitcherId || b.pitcherId === pitcherId) &&
          (!seasonIds.length || seasonIds.includes(b.seasonId ?? '')) &&
          access.canSeePlayer(b.pitcherId),
      ),
    [bullpens, pitcherId, seasonIds, access],
  );
  const pitches = useMemo(() => pitchesForBullpens(shown, allPitches), [shown, allPitches]);
  const sum = useMemo(() => bullpenSummary(pitches), [pitches]);
  const trend = useMemo(() => bullpenTrend(shown, pitches), [shown, pitches]);
  const staff = useMemo(() => (pitcherId ? [] : bullpenByPitcher(shown, pitches)), [pitcherId, shown, pitches]);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const typeName = (c: PitchTypeCode) => pitchTypes.find((t) => t.code === c)?.name ?? c;

  if (pitcherId && !access.canSeePlayer(pitcherId)) return <Empty text={`Individual stats are hidden. ${access.hiddenNote}`} />;

  const toggleSeason = (id: Id) =>
    setSeasonIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const typeCols: Column<BullpenTypeLine>[] = [
    { key: 'n', title: '#', render: (r) => r.pitches },
    { key: 'mix', title: 'Mix', render: (r) => fmtPct(r.mixPct), heat: (r) => heat(r.mixPct) },
    { key: 'k', title: 'Strikes', width: 64, render: (r) => r.strikes },
    { key: 'kp', title: 'Strike %', width: 72, render: (r) => fmtPct(r.strikePct), heat: (r) => heat(r.strikePct) },
  ];

  // Trend: strike % per session, overall or for one pitch type.
  const types = sum.byType.map((r) => r.type);
  const points = trend
    .map((t) => {
      const line = trendType === 'all' ? t.summary : t.summary.byType.find((r) => r.type === trendType);
      return { b: t.bullpen, n: line?.pitches ?? 0, pct: line?.strikePct ?? null };
    })
    .filter((p) => p.n > 0);
  const newestFirst = [...trend].reverse();

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
        <Chip label="All seasons" on={!seasonIds.length} onPress={() => setSeasonIds([])} />
        {usedSeasons.map((s) => (
          <Chip key={s.id} label={s.name} on={seasonIds.includes(s.id)} onPress={() => toggleSeason(s.id)} />
        ))}
      </ScrollView>

      {!shown.length ? (
        <Empty text="No bullpens yet. Add one from the Games tab: + Add game, scrimmage or bullpen, then Bullpen." />
      ) : (
        <>
          <StatTiles
            items={[
              { label: 'Sessions', value: String(shown.length) },
              { label: 'Pitches', value: String(sum.pitches) },
              { label: 'Strike %', value: fmtPct(sum.strikePct) },
              { label: 'Per session', value: shown.length ? String(Math.round(sum.pitches / shown.length)) : '–' },
            ]}
          />

          {!pitcherId && staff.length ? (
            <>
              <SectionTitle sub="Tap a pitcher for their bullpen report">Pitchers</SectionTitle>
              <StatTable
                rows={staff}
                rowKey={(r) => r.pitcherId}
                label={(r) => playerName(byId.get(r.pitcherId)) || 'Pitcher'}
                labelTitle="Pitcher"
                labelWidth={140}
                onPressRow={(r) => router.push(`/stats/bullpen/${r.pitcherId}`)}
                columns={[
                  { key: 's', title: 'Pens', render: (r) => r.sessions },
                  { key: 'n', title: '#', render: (r) => r.summary.pitches },
                  { key: 'kp', title: 'Strike %', width: 72, render: (r) => fmtPct(r.summary.strikePct), heat: (r) => heat(r.summary.strikePct) },
                  { key: 'last', title: 'Last', width: 96, render: (r) => r.lastDate },
                ]}
              />
            </>
          ) : null}

          <SectionTitle sub="Share of pitches thrown and strike % for each pitch type">Pitch mix and strike %</SectionTitle>
          <StatTable
            rows={sum.byType}
            rowKey={(r) => r.type}
            label={(r) => `${r.type} ${typeName(r.type)}`}
            labelTitle="Pitch"
            labelWidth={130}
            columns={typeCols}
          />

          <SectionTitle sub="Strike % each session, oldest to newest">Strike % over time</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
            <Chip label="All pitches" on={trendType === 'all'} onPress={() => setTrendType('all')} />
            {types.map((c) => (
              <Chip key={c} label={c} on={trendType === c} onPress={() => setTrendType(c)} />
            ))}
          </ScrollView>
          {points.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chart}>
              {points.map((p) => (
                <View key={p.b.id} style={st.barCol}>
                  <Text style={st.barVal}>{fmtPct(p.pct)}</Text>
                  <View style={st.barTrack}>
                    <View style={[st.bar, { height: `${Math.round((p.pct ?? 0) * 100)}%` }]} />
                  </View>
                  <Text style={st.barDate}>{p.b.date.slice(5)}</Text>
                  <Text style={st.barN}>{p.n}</Text>
                </View>
              ))}
            </ScrollView>
          ) : (
            <Empty text="No pitches of that type yet." />
          )}

          <SectionTitle sub="Newest first. Tap a session to open it">Sessions</SectionTitle>
          <StatTable
            rows={newestFirst}
            rowKey={(r) => r.bullpen.id}
            label={(r) => (pitcherId ? r.bullpen.date : `${r.bullpen.date.slice(5)} ${playerName(byId.get(r.bullpen.pitcherId))}`)}
            labelTitle="Session"
            labelWidth={pitcherId ? 100 : 150}
            onPressRow={(r) => router.push(`/bullpen/${r.bullpen.id}`)}
            columns={[
              { key: 'n', title: '#', render: (r) => r.summary.pitches },
              { key: 'kp', title: 'Strike %', width: 72, render: (r) => fmtPct(r.summary.strikePct), heat: (r) => heat(r.summary.strikePct) },
              ...types.flatMap((c): Column<(typeof newestFirst)[number]>[] => [
                {
                  key: `${c}-mix`,
                  title: `${c} mix`,
                  width: 64,
                  render: (r) => fmtPct(r.summary.byType.find((x) => x.type === c)?.mixPct ?? null),
                },
                {
                  key: `${c}-k`,
                  title: `${c} Str%`,
                  width: 64,
                  render: (r) => fmtPct(r.summary.byType.find((x) => x.type === c)?.strikePct ?? null),
                  heat: (r) => heat(r.summary.byType.find((x) => x.type === c)?.strikePct ?? null),
                },
              ]),
            ]}
          />
        </>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  chips: { paddingHorizontal: 16, paddingVertical: 8, gap: 6 },
  chart: { paddingHorizontal: 16, paddingVertical: 8, gap: 10, alignItems: 'flex-end' },
  barCol: { width: 40, alignItems: 'center' },
  barVal: { fontSize: 11, fontWeight: '700', color: Colors.light.text, marginBottom: 2 },
  barTrack: { width: 22, height: 110, backgroundColor: Colors.light.backgroundElement, borderRadius: 4, justifyContent: 'flex-end', overflow: 'hidden' },
  bar: { width: '100%', backgroundColor: Colors.light.accent, borderRadius: 4 },
  barDate: { fontSize: 11, color: Colors.light.textSecondary, marginTop: 4 },
  barN: { fontSize: 10, color: Colors.light.textSecondary },
});
