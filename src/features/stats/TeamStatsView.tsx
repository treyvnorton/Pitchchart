/**
 * Team-wide stats, for our team or an opponent: player tables (GameChanger
 * style, tap a name for their page), team-level split reports, and games.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useSettings } from '@/data/store';
import { battingLine, pitchingLine } from '@/stats/metrics';
import { lineScore, playerName, teamBattingByPlayer, teamBattingRows, teamPitchingByPlayer, teamPitchingRows } from '@/stats/reports';
import type { StatFilters } from '@/stats/filters';

import { battingCols, pitchingCols } from './columns';
import { FilterBar } from './FilterBar';
import { HITTER_VIEWS, HitterReports, type HitterView } from './HitterReports';
import { PITCHER_VIEWS, PitcherReports, type PitcherView } from './PitcherReports';
import { ChipRow, Empty, SectionTitle, Segmented, StatTable } from './ui';
import { useDerivedStats } from './useStats';
import { matchupTitle } from '@/features/schedule/logic';
import { useAccess } from '@/sync/access';

type Side = 'batting' | 'pitching' | 'games';

export function TeamStatsView({ teamId, header }: { teamId: string; header?: React.ReactNode }) {
  const d = useDerivedStats();
  const [filters, setFilters] = useState<StatFilters>({});
  const [side, setSide] = useState<Side>('batting');
  const [batView, setBatView] = useState<'players' | HitterView>('players');
  const [pitView, setPitView] = useState<'players' | PitcherView>('players');
  const team = d.teamsById.get(teamId);
  const scoreboards = useSettings().scoreboards;

  const bat = useMemo(() => teamBattingRows(d, teamId, filters), [d, teamId, filters]);
  const pit = useMemo(() => teamPitchingRows(d, teamId, filters), [d, teamId, filters]);
  const access = useAccess();
  // Team totals always show; individual rows only where this account may see them.
  const batters = useMemo(
    () => teamBattingByPlayer(d, teamId, filters).filter((r) => access.canSeePlayer(r.player?.id)),
    [d, teamId, filters, access],
  );
  const pitchers = useMemo(
    () => teamPitchingByPlayer(d, teamId, filters).filter((r) => access.canSeePlayer(r.player?.id)),
    [d, teamId, filters, access],
  );
  const teamBat = useMemo(() => battingLine(bat.pas), [bat]);
  const teamPit = useMemo(() => pitchingLine(pit.pas, pit.pitches), [pit]);

  const games = useMemo(() => {
    const seasonOk = (sid?: string) => !filters.seasonIds?.length || filters.seasonIds.includes(sid ?? '');
    return d.data.games
      .filter(
        (g) =>
          (g.teamId === teamId || g.opponentId === teamId) &&
          seasonOk(g.seasonId) &&
          (!filters.gameType || (g.gameType ?? 'game') === filters.gameType),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [d, teamId, filters.seasonIds, filters.gameType]);

  const openPlayer = (id: string) => router.push(`/player/${id}`);

  if (team && !team.isOurs && !access.scouting) {
    return (
      <View>
        {header}
        <Empty text={`Opponent stats are hidden. ${access.hiddenNote}`} />
      </View>
    );
  }

  return (
    <View>
      {header}
      <Segmented
        value={side}
        options={[
          { value: 'batting', label: 'Batting' },
          { value: 'pitching', label: 'Pitching' },
          { value: 'games', label: 'Games' },
        ]}
        onChange={setSide}
      />
      <FilterBar d={d} filters={filters} onChange={setFilters} teamId={teamId} />

      {side === 'batting' && (
        <>
          <ChipRow
            value={batView}
            options={[{ value: 'players', label: 'Players' }, ...HITTER_VIEWS.filter((v) => v.value !== 'overview')]}
            onChange={setBatView}
          />
          {batView === 'players' ? (
            batters.length || bat.pas.length ? (
              <>
                <SectionTitle sub="Tap a player for their counts, pitch types and spray chart">Hitters</SectionTitle>
                <StatTable
                  rows={[...batters, { player: undefined, line: teamBat }]}
                  rowKey={(r, i) => r.player?.id ?? `team-${i}`}
                  label={(r) => (r.player ? `${r.player.number ? '#' + r.player.number + ' ' : ''}${playerName(r.player)}` : 'Team')}
                  labelTitle="Player"
                  labelWidth={150}
                  onPressRow={(r) => r.player && openPlayer(r.player.id)}
                  columns={battingCols((r: { line: typeof teamBat }) => r.line)}
                />
              </>
            ) : (
              <Empty text="No plate appearances yet." />
            )
          ) : (
            <HitterReports pas={bat.pas} pitches={bat.pitches} view={batView} showViewPicker={false} />
          )}
        </>
      )}

      {side === 'pitching' && (
        <>
          <ChipRow
            value={pitView}
            options={[{ value: 'players', label: 'Pitchers' }, ...PITCHER_VIEWS.filter((v) => v.value !== 'overview')]}
            onChange={setPitView}
          />
          {pitView === 'players' ? (
            pitchers.length || pit.pitches.length ? (
              <>
                <SectionTitle sub="Tap a pitcher for pitch mix by count and situation">Pitchers</SectionTitle>
                <StatTable
                  rows={[...pitchers, { player: undefined, line: teamPit }]}
                  rowKey={(r, i) => r.player?.id ?? `team-${i}`}
                  label={(r) => (r.player ? `${r.player.number ? '#' + r.player.number + ' ' : ''}${playerName(r.player)}` : 'Team')}
                  labelTitle="Pitcher"
                  labelWidth={150}
                  onPressRow={(r) => r.player && openPlayer(r.player.id)}
                  columns={pitchingCols((r: { line: typeof teamPit }) => r.line)}
                />
              </>
            ) : (
              <Empty text="No pitches yet." />
            )
          ) : (
            <PitcherReports d={d} teamId={teamId} pas={pit.pas} pitches={pit.pitches} view={pitView} showViewPicker={false} />
          )}
        </>
      )}

      {side === 'games' && (
        <View style={{ paddingTop: 4 }}>
          {games.length === 0 && <Empty text="No games yet." />}
          {games.map((g) => {
            const ls = lineScore(d, g.id, scoreboards[g.id]);
            const ours = g.teamId === teamId;
            const usRuns = (g.homeAway === 'home') === ours ? ls.home.total : ls.away.total;
            const themRuns = (g.homeAway === 'home') === ours ? ls.away.total : ls.home.total;
            const otherId = ours ? g.opponentId : g.teamId;
            const res = g.status !== 'final' || g.gameType === 'scrimmage' ? '' : usRuns > themRuns ? 'W' : usRuns < themRuns ? 'L' : 'T';
            const isHome = ours ? g.homeAway === 'home' : g.homeAway === 'away';
            return (
              <Pressable key={g.id} style={st.game} onPress={() => router.push(`/stats/game/${g.id}`)}>
                <View style={{ flex: 1 }}>
                  <Text style={st.gameTitle}>
                    {matchupTitle({ homeAway: isHome ? 'home' : 'away', gameType: g.gameType }, d.teamsById.get(otherId)?.name)}
                  </Text>
                  <Text style={st.gameSub}>
                    {g.date} · {g.status === 'final' ? 'Final' : g.status.replace('_', ' ')}
                  </Text>
                </View>
                <Text style={[st.score, res === 'W' && { color: '#2e7d32' }, res === 'L' && { color: Colors.light.danger }]}>
                  {res} {usRuns}-{themRuns}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {team && !team.isOurs && side !== 'games' && (
        <Pressable style={st.scout} onPress={() => router.push(`/stats/scouting/${teamId}`)}>
          <Text style={st.scoutText}>Open scouting report for {team.name}</Text>
        </Pressable>
      )}
      <View style={{ height: 40 }} />
    </View>
  );
}

const st = StyleSheet.create({
  game: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.light.border,
  },
  gameTitle: { fontSize: 15, fontWeight: '600' },
  gameSub: { color: Colors.light.textSecondary, marginTop: 2, fontSize: 12 },
  score: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  scout: { margin: 16, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: Colors.light.accent, alignItems: 'center' },
  scoutText: { color: Colors.light.accent, fontWeight: '700' },
});
