/**
 * Games tab: the season schedule and results, as in GameChanger's Schedule.
 * Live games first, then upcoming, then past games still missing a result,
 * then results newest first. Record at the top.
 */
import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useSettings, useTable } from '@/data/store';
import type { Game, Id } from '@/data/types';
import { Button, ButtonRow, Card, EmptyState, Screen, SectionHeader, StatTiles, Title } from '@/features/common/ui';
import { BullpenList } from '@/features/bullpen/BullpenList';
import { GameRow, SeasonPicker } from '@/features/teams/components';
import { scoreFrom, useActiveSeason, useOurTeam, useSeasons, useTeamsById } from '@/features/teams/hooks';
import { QuickStartSheet } from './QuickStartSheet';
import { computeRecord, formatRecord, splitSchedule, streak } from './logic';

export function ScheduleScreen() {
  const us = useOurTeam();
  const seasons = useSeasons();
  const active = useActiveSeason();
  const [picked, setPicked] = useState<Id | null | undefined>(undefined);
  const [quickOpen, setQuickOpen] = useState(false);
  const seasonId = picked === undefined ? (active?.id ?? null) : picked;
  const games = useTable('games');
  const { scoreboards, setupDone } = useSettings();
  const teams = useTeamsById();
  const scoreOf = (g: Game) => scoreFrom(scoreboards, g);

  const shown = useMemo(
    () => games.filter((g) => (!us || g.teamId === us.id) && (!seasonId || g.seasonId === seasonId)),
    [games, us, seasonId],
  );
  const sections = useMemo(() => splitSchedule(shown), [shown]);
  const record = computeRecord(shown, scoreOf);
  const st = streak(shown, scoreOf);
  const seasonName = (id?: Id) => seasons.find((s) => s.id === id)?.name;

  // First launch: set up the team and its first season (with innings per game).
  if (!setupDone && seasons.length === 0 && games.length === 0) return <Redirect href="/setup" />;

  const list = (title: string, data: Game[]) =>
    data.length ? (
      <View key={title}>
        <SectionHeader title={`${title} (${data.length})`} />
        <Card>
          {data.map((g, i) => (
            <GameRow
              key={g.id}
              game={g}
              opponent={teams.get(g.opponentId)}
              score={scoreOf(g)}
              last={i === data.length - 1}
              showSeason={!seasonId}
              seasonName={seasonName(g.seasonId)}
            />
          ))}
        </Card>
      </View>
    ) : null;

  return (
    <Screen>
      <Title sub={seasonId ? seasonName(seasonId) : 'All seasons'}>{us?.name ?? 'Our Team'}</Title>
      <SeasonPicker seasons={seasons} value={seasonId} onChange={setPicked} />
      <StatTiles
        items={[
          { label: 'Record', value: formatRecord(record) },
          { label: 'Runs for', value: record.runsFor },
          { label: 'Runs against', value: record.runsAgainst },
          { label: 'Streak', value: st || '–' },
        ]}
      />
      <ButtonRow>
        <Button
          label="+ Add game, scrimmage or bullpen"
          testID="schedule-game"
          onPress={() => router.push({ pathname: '/schedule/edit', params: seasonId ? { seasonId } : {} })}
        />
        <Button label="Quick start" kind="secondary" testID="quick-start" onPress={() => setQuickOpen(true)} />
      </ButtonRow>
      {shown.length === 0 ? (
        <View style={{ marginTop: 20 }}>
          <EmptyState
            title="No games yet"
            body={
              seasons.length === 0
                ? 'Start by adding a season (with innings per game) in Settings, then schedule your first game.'
                : 'Schedule a game to set lineups and chart it.'
            }
          />
        </View>
      ) : (
        <>
          {list('In progress', sections.live)}
          {list('Upcoming', sections.upcoming)}
          {list('Needs result', sections.needsResult)}
          {list('Results', sections.results)}
        </>
      )}
      <BullpenList seasonId={seasonId} />
      <QuickStartSheet visible={quickOpen} onClose={() => setQuickOpen(false)} />
    </Screen>
  );
}
