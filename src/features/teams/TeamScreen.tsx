/**
 * Team page. For an opponent: record against them, their saved roster, games
 * against them and a link to the scouting report. For our team: record by
 * season and links to each season.
 */
import { router, Stack } from 'expo-router';
import { useMemo } from 'react';
import { Text } from 'react-native';

import { pushLoose } from '@/features/common/nav';
import { useRecord, useSettings, useTable } from '@/data/store';
import type { Id } from '@/data/types';
import { Badge, Button, ButtonRow, Card, EmptyState, ListRow, Screen, SectionHeader, StatTiles, Title, palette } from '@/features/common/ui';
import { RosterList } from '@/features/roster/RosterScreen';
import { computeRecord, formatRecord, sortGames } from '@/features/schedule/logic';
import { GameRow } from './components';
import { scoreFrom, useActiveSeason, useSeasons, useTeamsById } from './hooks';

export function TeamScreen({ teamId }: { teamId: Id }) {
  const team = useRecord('teams', teamId);
  const games = useTable('games');
  const { scoreboards } = useSettings();
  const teams = useTeamsById();
  const seasons = useSeasons();
  const active = useActiveSeason();
  const scoreOf = (g: (typeof games)[number]) => scoreFrom(scoreboards, g);

  const teamGames = useMemo(
    () => games.filter((g) => (team?.isOurs ? g.teamId === teamId : g.opponentId === teamId)),
    [games, team, teamId],
  );

  if (!team) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Team' }} />
        <EmptyState title="Team not found" />
      </Screen>
    );
  }

  const rec = computeRecord(teamGames, scoreOf);
  const ordered = sortGames(teamGames, 'desc');

  if (team.isOurs) {
    return (
      <Screen>
        <Stack.Screen options={{ title: team.name }} />
        <Title sub={team.notes}>{team.name}</Title>
        <StatTiles
          items={[
            { label: 'All-time', value: formatRecord(rec) },
            { label: 'Seasons', value: seasons.length },
            { label: 'Games', value: teamGames.length },
          ]}
        />
        <ButtonRow>
          <Button label="Edit team" kind="secondary" onPress={() => router.push({ pathname: '/team/edit', params: { id: team.id } })} />
          <Button label="Team stats" kind="secondary" onPress={() => pushLoose(`/stats/team/${team.id}`)} />
        </ButtonRow>
        <SectionHeader title="Seasons" right={<Button label="+ New season" small kind="ghost" onPress={() => router.push('/season/edit')} />} />
        <Card>
          {seasons.length ? (
            seasons.map((s, i) => {
              const r = computeRecord(teamGames.filter((g) => g.seasonId === s.id), scoreOf);
              return (
                <ListRow
                  key={s.id}
                  last={i === seasons.length - 1}
                  title={s.name}
                  subtitle={`Record ${formatRecord(r)}`}
                  right={s.id === active?.id ? <Badge label="Active" tone="accent" /> : null}
                  onPress={() => router.push(`/season/${s.id}`)}
                />
              );
            })
          ) : (
            <ListRow last title="No seasons yet" subtitle="Add one to organize your schedule and roster" />
          )}
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: team.name }} />
      <Title sub={team.notes}>{team.name}</Title>
      <StatTiles
        items={[
          { label: 'Record vs', value: formatRecord(rec) },
          { label: 'Runs for', value: rec.runsFor },
          { label: 'Runs against', value: rec.runsAgainst },
          { label: 'Games', value: teamGames.length },
        ]}
      />
      <ButtonRow>
        <Button
          label="Schedule game"
          onPress={() => router.push({ pathname: '/schedule/edit', params: { opponentId: team.id } })}
        />
        <Button label="Scouting report" kind="secondary" onPress={() => pushLoose(`/stats/scouting/${team.id}`)} />
        <Button label="Edit team" kind="secondary" onPress={() => router.push({ pathname: '/team/edit', params: { id: team.id } })} />
      </ButtonRow>

      <SectionHeader title="Roster" />
      <Text style={{ color: palette.inkSoft, fontSize: 13, marginBottom: 4 }}>
        Saved and reused for every game against {team.shortName || team.name}. Players keep one stat history across seasons.
      </Text>
      <RosterList team={team} seasonFilter={false} />

      <SectionHeader title={`Games vs ${team.shortName || team.name}`} />
      {ordered.length ? (
        <Card>
          {ordered.map((g, i) => (
            <GameRow
              key={g.id}
              game={g}
              opponent={teams.get(g.opponentId)}
              score={scoreOf(g)}
              last={i === ordered.length - 1}
              showSeason
              seasonName={seasons.find((s) => s.id === g.seasonId)?.name}
            />
          ))}
        </Card>
      ) : (
        <EmptyState title="No games yet" />
      )}
    </Screen>
  );
}
