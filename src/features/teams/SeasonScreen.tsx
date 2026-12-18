/** Season page: record, schedule and roster for one season. */
import { router, Stack } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { useRecord, useSettings, useTable } from '@/data/store';
import type { Id } from '@/data/types';
import { formatLongDate } from '@/features/common/format';
import { Badge, Button, ButtonRow, Card, EmptyState, Screen, SectionHeader, StatTiles, Title } from '@/features/common/ui';
import { rosterRows } from '@/features/roster/logic';
import { computeRecord, formatRecord, sortGames, streak } from '@/features/schedule/logic';
import { DEFAULT_INNINGS, setActiveSeason } from './actions';
import { GameRow, PlayerRow } from './components';
import { scoreFrom, useActiveSeason, useTeamsById } from './hooks';

export function SeasonScreen({ seasonId }: { seasonId: Id }) {
  const season = useRecord('seasons', seasonId);
  const active = useActiveSeason();
  const games = useTable('games');
  const players = useTable('players');
  const entries = useTable('rosterEntries');
  const { scoreboards } = useSettings();
  const teams = useTeamsById();

  const seasonGames = useMemo(() => sortGames(games.filter((g) => g.seasonId === seasonId)), [games, seasonId]);
  const roster = useMemo(
    () => (season ? rosterRows(players, entries, season.teamId, seasonId) : []),
    [players, entries, season, seasonId],
  );

  if (!season) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Season' }} />
        <EmptyState title="Season not found" />
      </Screen>
    );
  }

  const scoreOf = (g: (typeof games)[number]) => scoreFrom(scoreboards, g);
  const rec = computeRecord(seasonGames, scoreOf);
  const isActive = active?.id === season.id;
  const dates = [season.startDate, season.endDate].filter(Boolean).map((d) => formatLongDate(d!)).join(' – ');

  return (
    <Screen>
      <Stack.Screen options={{ title: season.name }} />
      <Title sub={dates || undefined}>{season.name}</Title>
      {isActive ? (
        <View style={{ flexDirection: 'row', marginBottom: 12 }}>
          <Badge label="Active season" tone="accent" />
        </View>
      ) : null}
      <StatTiles
        items={[
          { label: 'Record', value: formatRecord(rec) },
          { label: 'Games', value: seasonGames.length },
          { label: 'Players', value: roster.length },
          { label: 'Innings/game', value: season.inningsPerGame ?? DEFAULT_INNINGS },
          { label: 'Streak', value: streak(seasonGames, scoreOf) || '–' },
        ]}
      />
      <ButtonRow>
        {!isActive ? <Button label="Make active" onPress={() => setActiveSeason(season.id)} /> : null}
        <Button label="Add game or scrimmage" kind="secondary" onPress={() => router.push({ pathname: "/schedule/edit", params: { seasonId } })} />
        <Button label="Edit season" kind="secondary" onPress={() => router.push({ pathname: '/season/edit', params: { id: seasonId } })} />
      </ButtonRow>

      <SectionHeader title="Schedule" />
      {seasonGames.length ? (
        <Card>
          {seasonGames.map((g, i) => (
            <GameRow key={g.id} game={g} opponent={teams.get(g.opponentId)} score={scoreOf(g)} last={i === seasonGames.length - 1} />
          ))}
        </Card>
      ) : (
        <EmptyState title="No games in this season yet" />
      )}

      <SectionHeader title="Roster" />
      {roster.length ? (
        <Card>
          {roster.map((r, i) => (
            <PlayerRow key={r.player.id} row={r} last={i === roster.length - 1} />
          ))}
        </Card>
      ) : (
        <EmptyState title="No one on this season’s roster" body="Add players from the Roster tab with this season selected." />
      )}
    </Screen>
  );
}
