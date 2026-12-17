/**
 * Scouting report: one page per opponent, built from every game we've charted
 * against them. Their hitters' weaknesses by count and pitch type, and their
 * pitchers' pitch mix by count.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { fmtAvg, fmtPct } from '@/stats/metrics';
import { playerName, scoutingReport } from '@/stats/reports';
import type { StatFilters } from '@/stats/filters';

import { mixCols } from './columns';
import { FilterBar } from './FilterBar';
import { Empty, Note, SectionTitle, Segmented, StatTable } from './ui';
import { useDerivedStats } from './useStats';

export function ScoutingReportView({ opponentId }: { opponentId: string }) {
  const d = useDerivedStats();
  const [filters, setFilters] = useState<StatFilters>({});
  const [side, setSide] = useState<'hitters' | 'pitchers'>('hitters');
  const rep = useMemo(() => scoutingReport(d, opponentId, filters), [d, opponentId, filters]);

  return (
    <View>
      <View style={st.head}>
        <Text style={st.title}>{rep.opponentName}</Text>
        <Text style={st.sub}>
          {rep.games.length} game{rep.games.length === 1 ? '' : 's'} charted
          {rep.games.length ? ` · ${rep.games[0].date} to ${rep.games[rep.games.length - 1].date}` : ''}
        </Text>
      </View>
      <FilterBar d={d} filters={filters} onChange={setFilters} teamId={opponentId} showOpponent={false} />
      <Segmented
        value={side}
        options={[
          { value: 'hitters', label: `Their hitters (${rep.hitters.length})` },
          { value: 'pitchers', label: `Their pitchers (${rep.pitchers.length})` },
        ]}
        onChange={setSide}
      />
      {side === 'hitters' ? (
        rep.hitters.length === 0 ? (
          <Empty text="No charted at-bats against this team yet." />
        ) : (
          rep.hitters.map((h) => {
            const types = h.byPitchType.filter((t) => t.counts.swings > 0);
            return (
              <View key={h.player.id} style={st.card}>
                <Pressable onPress={() => router.push(`/stats/player/${h.player.id}`)}>
                  <Text style={st.name}>
                    {h.player.number ? `#${h.player.number} ` : ''}
                    {playerName(h.player)} <Text style={st.hand}>{h.player.bats ?? '?'}/{h.player.throws ?? '?'}</Text>
                  </Text>
                </Pressable>
                <Text style={st.line}>
                  {h.line.PA} PA · {fmtAvg(h.line.AVG)}/{fmtAvg(h.line.OBP)}/{fmtAvg(h.line.SLG)} · K {fmtPct(h.line.Kpct)} · BB{' '}
                  {fmtPct(h.line.BBpct)} · 1st-pitch swing {fmtPct(h.firstPitchSwingPct)} · GB {fmtPct(h.mix.pct.ground)} · FB{' '}
                  {fmtPct(h.mix.pct.fly)}
                </Text>
                {h.notes.length > 0 && (
                  <View style={st.notes}>
                    {h.notes.map((n) => (
                      <Text key={n} style={st.note}>
                        • {n}
                      </Text>
                    ))}
                  </View>
                )}
                {types.length > 0 && (
                  <View style={st.typeRow}>
                    {types.map((t) => (
                      <View key={t.pitchType} style={st.typePill}>
                        <Text style={st.typeCode}>{t.pitchType}</Text>
                        <Text style={st.typeStat}>
                          {fmtPct(t.counts.whiffPct)} whiff · {t.counts.swings} sw
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })
        )
      ) : rep.pitchers.length === 0 ? (
        <Empty text="No charted pitches from this team yet." />
      ) : (
        rep.pitchers.map((p) => (
          <View key={p.player.id} style={st.pitcher}>
            <Pressable onPress={() => router.push(`/stats/player/${p.player.id}`)} style={{ paddingHorizontal: 16 }}>
              <Text style={st.name}>
                {p.player.number ? `#${p.player.number} ` : ''}
                {playerName(p.player)} <Text style={st.hand}>{p.player.throws ?? '?'}HP</Text>
              </Text>
              <Text style={st.line}>
                {p.line.IP} IP · {p.line.pitches} pitches · strikes {fmtPct(p.line.strikePct)} · 1st-pitch strikes{' '}
                {fmtPct(p.firstPitchStrikePct)} · K {fmtPct(p.line.Kpct)} · BB {fmtPct(p.line.BBpct)}
              </Text>
            </Pressable>
            {p.notes.length > 0 && (
              <View style={[st.notes, { paddingHorizontal: 16 }]}>
                {p.notes.map((n) => (
                  <Text key={n} style={st.note}>
                    • {n}
                  </Text>
                ))}
              </View>
            )}
            <SectionTitle>Pitch mix by count</SectionTitle>
            <StatTable
              rows={[p.mixByCount.overall, ...p.mixByCount.counts]}
              rowKey={(r) => r.key}
              label={(r) => r.label}
              labelTitle="Count"
              labelWidth={84}
              columns={mixCols(p.types)}
              dimRow={(r) => r.total < 6}
            />
          </View>
        ))
      )}
      <Note>Notes appear once a hitter or pitcher has enough charted pitches to trust (6 or more in that spot).</Note>
      <View style={{ height: 40 }} />
    </View>
  );
}

const st = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingTop: 12 },
  title: { fontSize: 20, fontWeight: '700' },
  sub: { color: Colors.light.textSecondary, marginTop: 2 },
  card: {
    marginHorizontal: 16,
    marginVertical: 6,
    padding: 12,
    borderRadius: 10,
    backgroundColor: Colors.light.backgroundElement,
  },
  pitcher: { paddingTop: 14, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: Colors.light.border },
  name: { fontSize: 16, fontWeight: '700', color: Colors.light.accent },
  hand: { color: Colors.light.textSecondary, fontWeight: '500', fontSize: 13 },
  line: { color: Colors.light.text, fontSize: 12, marginTop: 4, fontVariant: ['tabular-nums'] },
  notes: { marginTop: 6, gap: 2 },
  note: { fontSize: 13, color: Colors.light.text, fontWeight: '500' },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  typePill: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, backgroundColor: Colors.light.background },
  typeCode: { fontWeight: '700', fontSize: 12 },
  typeStat: { fontSize: 11, color: Colors.light.textSecondary },
});
