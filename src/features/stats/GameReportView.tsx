/**
 * One game's report: line score, pitch counts per pitcher, and every batter's
 * at-bats with the pitch sequence (like the game summary, read-only here).
 */
import { useAccess } from '@/sync/access';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { PA_RESULT_SHORT } from '@/data/pitchTypes';
import { fmtPct } from '@/stats/metrics';
import { gameReport, playerName } from '@/stats/reports';

import { battingCols, pitchingCols } from './columns';
import { Empty, Note, SectionTitle, Segmented, StatTable } from './ui';
import { useDerivedStats, useFinalScore } from './useStats';

export function GameReportView({ gameId }: { gameId: string }) {
  const access = useAccess();
  const d = useDerivedStats();
  const finalScore = useFinalScore(gameId);
  const game = d.gamesById.get(gameId);
  const report = useMemo(() => (game ? gameReport(d, gameId, finalScore) : null), [d, gameId, game, finalScore]);
  const [sideIdx, setSideIdx] = useState<'0' | '1'>(game && game.homeAway === 'home' ? '1' : '0');
  if (!game || !report) return <Empty text="Game not found." />;
  const ls = report.lineScore;
  const fullSide = report.sides[Number(sideIdx)];
  // Totals stay; individual rows only where this account may see them.
  const side = {
    ...fullSide,
    batters: fullSide.batters.filter((b) => access.canSeePlayer(b.player.id)),
    opposingPitchers: fullSide.opposingPitchers.filter((p) => access.canSeePlayer(p.player.id)),
  };
  const opp = d.teamsById.get(game.opponentId);

  return (
    <View>
      <View style={st.head}>
        <Text style={st.title}>
          {game.gameType === 'scrimmage'
            ? `Scrimmage: ${d.teamsById.get(game.teamId)?.name ?? 'Us'} vs ${opp?.name ?? 'Squad B'}`
            : `${game.homeAway === 'home' ? 'vs' : '@'} ${opp?.name ?? 'Opponent'}`}
        </Text>
        <Text style={st.sub}>
          {game.date}
          {game.location ? ` · ${game.location}` : ''} · {game.status === 'final' ? 'Final' : game.status.replace('_', ' ')}
        </Text>
      </View>

      <ScrollView horizontal contentContainerStyle={st.ls}>
        <View>
          <View style={st.lsRow}>
            <Text style={[st.lsCell, st.lsTeam, st.lsHead]} />
            {ls.innings.map((i) => (
              <Text key={i} style={[st.lsCell, st.lsHead]}>
                {i}
              </Text>
            ))}
            <Text style={[st.lsCell, st.lsHead, st.lsTotal]}>R</Text>
          </View>
          {[ls.away, ls.home].map((t) => (
            <View key={t.teamId} style={st.lsRow}>
              <Text style={[st.lsCell, st.lsTeam]}>{t.name}</Text>
              {t.runs.map((r, i) => (
                <Text key={i} style={st.lsCell}>
                  {r === null ? (i + 1 > game.inningsScheduled ? '' : 'x') : r}
                </Text>
              ))}
              <Text style={[st.lsCell, st.lsTotal]}>{t.total}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <Note>Runs per inning come from the scoreboard copied onto each pitch.</Note>

      <Segmented
        value={sideIdx}
        options={report.sides.map((s, i) => ({ value: String(i) as '0' | '1', label: `${s.name} batting` }))}
        onChange={setSideIdx}
      />

      <SectionTitle sub="Pitchers who faced this lineup">Pitch counts</SectionTitle>
      <StatTable
        rows={side.opposingPitchers}
        rowKey={(r) => r.player.id}
        label={(r) => playerName(r.player)}
        labelTitle="Pitcher"
        labelWidth={130}
        onPressRow={(r) => router.push(`/player/${r.player.id}`)}
        columns={[
          { key: 'P', title: 'P', width: 40, render: (r) => r.line.pitches },
          { key: 'S', title: 'Str', width: 40, render: (r) => r.line.strikes },
          { key: 'B', title: 'Ball', width: 40, render: (r) => r.line.pitches - r.line.strikes },
          { key: 'Sp', title: 'S%', width: 44, render: (r) => fmtPct(r.line.strikePct) },
          ...pitchingCols((r: (typeof side.opposingPitchers)[number]) => r.line).filter((c) => ['IP', 'BF', 'H', 'BB', 'HBP', 'K'].includes(c.key)),
        ]}
      />

      <SectionTitle>Batting</SectionTitle>
      <StatTable
        rows={[...side.batters.map((b) => ({ key: b.player.id, b })), { key: 'team', b: undefined }]}
        rowKey={(r) => r.key}
        label={(r) => (r.b ? `${r.b.lineupSpot}. ${playerName(r.b.player)}` : 'Team')}
        labelTitle="Batter"
        labelWidth={150}
        onPressRow={(r) => r.b && router.push(`/player/${r.b.player.id}`)}
        columns={battingCols((r: { b?: (typeof side.batters)[number] }) => (r.b ? r.b.line : side.totals), { compact: true })}
      />

      <SectionTitle sub="B ball · C called strike · S swinging strike · F foul · X in play · HB hit by pitch">At-bats</SectionTitle>
      {side.batters.map((b) => (
        <View key={b.player.id} style={st.batter}>
          <Text style={st.batterName}>
            {b.lineupSpot}. {playerName(b.player)}
          </Text>
          {b.atBats.map((ab, i) => (
            <View key={i} style={st.ab}>
              <Text style={st.abInning}>Inn {ab.inning}</Text>
              <Text style={st.abResult}>{ab.result in PA_RESULT_SHORT ? PA_RESULT_SHORT[ab.result as keyof typeof PA_RESULT_SHORT] : ab.result}</Text>
              <Text style={st.abSeq} numberOfLines={2}>
                {ab.sequence || '—'}
              </Text>
            </View>
          ))}
        </View>
      ))}
      <View style={{ height: 40 }} />
    </View>
  );
}

const st = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingTop: 12 },
  title: { fontSize: 20, fontWeight: '700' },
  sub: { color: Colors.light.textSecondary, marginTop: 2 },
  ls: { paddingHorizontal: 16, paddingVertical: 12 },
  lsRow: { flexDirection: 'row' },
  lsCell: { width: 28, textAlign: 'center', paddingVertical: 6, fontSize: 14, fontVariant: ['tabular-nums'] },
  lsHead: { color: Colors.light.textSecondary, fontWeight: '700', fontSize: 12 },
  lsTeam: { width: 56, textAlign: 'left', fontWeight: '700' },
  lsTotal: { fontWeight: '800', width: 34 },
  batter: { paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: Colors.light.border },
  batterName: { fontWeight: '700', marginBottom: 4 },
  ab: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 2 },
  abInning: { width: 44, color: Colors.light.textSecondary, fontSize: 12 },
  abResult: { width: 44, fontWeight: '700', fontSize: 13 },
  abSeq: { flex: 1, fontSize: 12, color: Colors.light.text, fontVariant: ['tabular-nums'] },
});
