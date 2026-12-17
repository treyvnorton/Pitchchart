/**
 * One game: matchup, details, lineups and the next step for its status.
 * Scheduled → set lineups and start charting. In progress → resume charting,
 * end the game. Final → score, game report, reopen.
 */
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { currentLineup, getScoreboard, playerName, setScoreboard } from '@/data/repo';
import { useRecord, useSettings, useTable } from '@/data/store';
import type { Game, Id, Player } from '@/data/types';
import { confirm } from '@/features/common/confirm';
import { pushLoose } from '@/features/common/nav';
import { formatLongDate, formatTime } from '@/features/common/format';
import {
  Badge,
  Button,
  ButtonRow,
  Card,
  EmptyState,
  Jersey,
  ListRow,
  Screen,
  SectionHeader,
  palette,
} from '@/features/common/ui';
import { setGameStatus } from '@/features/teams/actions';
import { GameBadge } from '@/features/teams/components';
import { scoreFrom, useOurTeam, useSeasons } from '@/features/teams/hooks';
import { computeRecord, formatRecord, vsAt } from './logic';

export function GameDetailScreen({ gameId }: { gameId: Id }) {
  const game = useRecord('games', gameId);
  const us = useOurTeam();
  const opp = useRecord('teams', game?.opponentId);
  const seasons = useSeasons();
  const games = useTable('games');
  const { scoreboards } = useSettings();
  const slots = useTable('lineupSlots');
  const apps = useTable('pitchingAppearances');
  const players = useTable('players');
  const pas = useTable('plateAppearances');
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  if (!game) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Game' }} />
        <EmptyState title="Game not found" action={<Button label="Back" onPress={() => router.back()} />} />
      </Screen>
    );
  }

  const scrimmage = game.gameType === 'scrimmage';
  const score = scoreFrom(scoreboards, game);
  const season = seasons.find((s) => s.id === game.seasonId);
  const vsOpp = games.filter((g) => g.opponentId === game.opponentId);
  const recVs = computeRecord(vsOpp, (g) => scoreFrom(scoreboards, g));
  const charted = pas.filter((p) => p.gameId === game.id).length;
  const ourLineup = currentLineup(slots, game.id, game.teamId);
  const theirLineup = currentLineup(slots, game.id, game.opponentId);
  const hasLineups = ourLineup.size > 0 || theirLineup.size > 0;
  const pitchersFor = (teamId: Id) =>
    apps
      .filter((a) => a.gameId === game.id && a.teamId === teamId)
      .sort((a, b) => a.order - b.order)
      .map((a) => byId.get(a.pitcherId));

  const start = () => {
    if (!hasLineups) {
      router.push(`/schedule/lineup/${game.id}`);
      return;
    }
    setGameStatus(game.id, 'in_progress');
    router.push(`/game/${game.id}`);
  };

  const when = [formatLongDate(game.date), game.time ? formatTime(`${game.date}T${game.time}`) : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen>
      <Stack.Screen
        options={{ title: scrimmage ? 'Scrimmage' : `${vsAt(game.homeAway)} ${opp?.shortName || opp?.name || 'Opponent'}` }}
      />
      <Card style={{ paddingVertical: 16 }}>
        <View style={st.matchup}>
          <TeamSide label={game.homeAway === 'away' ? us?.name : opp?.name} tag="Away" runs={score?.[game.homeAway === 'away' ? 'us' : 'them']} />
          <Text style={st.at}>@</Text>
          <TeamSide label={game.homeAway === 'home' ? us?.name : opp?.name} tag="Home" runs={score?.[game.homeAway === 'home' ? 'us' : 'them']} />
        </View>
        <View style={{ alignItems: 'center', marginTop: 10, gap: 6 }}>
          {scrimmage ? <Badge label="Intrasquad scrimmage" tone="accent" /> : null}
          <GameBadge game={game} score={score} />
          {game.status === 'scheduled' ? <Badge label="Scheduled" tone="accent" /> : null}
          <Text style={st.meta}>{when}</Text>
          {game.location ? <Text style={st.meta}>{game.location}</Text> : null}
          <Text style={st.meta}>
            {[season?.name, `${game.inningsScheduled} innings`, charted ? `${charted} at-bats charted` : '']
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </Card>

      <ButtonRow>
        {game.status === 'scheduled' ? (
          <>
            <Button label={hasLineups ? 'Start charting' : 'Set lineups'} onPress={start} testID="start-game" />
            {hasLineups ? (
              <Button label="Edit lineups" kind="secondary" onPress={() => router.push(`/schedule/lineup/${game.id}`)} />
            ) : null}
          </>
        ) : null}
        {game.status === 'in_progress' ? (
          <>
            <Button label="Resume charting" onPress={() => router.push(`/game/${game.id}`)} />
            <Button
              label="End game"
              kind="secondary"
              onPress={() =>
                confirm('Mark game final?', 'The final score is the one on the chart scoreboard. You can still edit it after.', () =>
                  setGameStatus(game.id, 'final'),
                )
              }
            />
          </>
        ) : null}
        {game.status === 'final' ? (
          <>
            <Button label="Game report" onPress={() => pushLoose(`/stats/game/${game.id}`)} />
            <Button label="Open chart" kind="secondary" onPress={() => router.push(`/game/${game.id}`)} />
          </>
        ) : null}
        <Button label="Edit details" kind="secondary" onPress={() => router.push({ pathname: '/schedule/edit', params: { id: game.id } })} />
      </ButtonRow>

      {game.status !== 'in_progress' ? (
        <ScoreEditor game={game} labels={scrimmage ? [`${us?.name ?? 'Our'} runs`, `${opp?.name ?? 'Squad B'} runs`] : undefined} />
      ) : null}

      {hasLineups ? (
        <>
          <LineupCard title={`${us?.name ?? 'Our'} lineup`} lineup={ourLineup} byId={byId} pitchers={pitchersFor(game.teamId)} />
          <LineupCard title={`${opp?.name ?? 'Opponent'} lineup`} lineup={theirLineup} byId={byId} pitchers={pitchersFor(game.opponentId)} />
        </>
      ) : null}

      {scrimmage ? (
        <Text style={[st.meta, { marginTop: 16 }]}>
          Both squads are your players. Every at-bat and pitch counts in their stats, marked as scrimmage so you can filter it
          in or out. Scrimmages don&apos;t count toward your record.
        </Text>
      ) : (
        <>
          <SectionHeader title="Opponent" />
          <Card>
            <ListRow
              last
              title={opp?.name ?? 'Opponent'}
              subtitle={`Record vs: ${formatRecord(recVs)} · ${vsOpp.length} game${vsOpp.length === 1 ? '' : 's'} scheduled`}
              onPress={opp ? () => router.push(`/team/${opp.id}`) : undefined}
            />
          </Card>
        </>
      )}

      {game.status === 'final' ? (
        <View style={{ marginTop: 20 }}>
          <Button
            label="Reopen game"
            kind="ghost"
            onPress={() => confirm('Reopen game?', 'It goes back to in progress so you can keep charting.', () => setGameStatus(game.id, 'in_progress'))}
          />
        </View>
      ) : null}
    </Screen>
  );
}

function TeamSide({ label, tag, runs }: { label?: string; tag: string; runs?: number }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={st.tag}>{tag}</Text>
      <Text style={st.team} numberOfLines={2}>
        {label ?? '—'}
      </Text>
      <Text style={st.runs}>{runs ?? '–'}</Text>
    </View>
  );
}

/** Hand entry of the final score (writes the same scoreboard the chart uses). */
function ScoreEditor({ game, labels }: { game: Game; labels?: [string, string] }) {
  const [open, setOpen] = useState(false);
  const { scoreboards } = useSettings();
  const sb = scoreboards[game.id] ?? getScoreboard(game.id);
  const bump = (k: 'ourRuns' | 'theirRuns', d: number) =>
    setScoreboard({ ...sb, [k]: Math.max(0, sb[k] + d) });
  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} style={{ marginTop: 10 }}>
        <Text style={{ color: palette.accent, fontWeight: '600' }}>
          {game.status === 'final' ? 'Edit final score' : 'Enter a score without charting'}
        </Text>
      </Pressable>
    );
  }
  return (
    <Card style={{ marginTop: 12, paddingVertical: 12 }}>
      {(['ourRuns', 'theirRuns'] as const).map((k) => (
        <View key={k} style={st.stepRow}>
          <Text style={{ flex: 1, fontSize: 16, fontWeight: '600' }}>{k === 'ourRuns' ? (labels?.[0] ?? 'Our runs') : (labels?.[1] ?? 'Their runs')}</Text>
          <Button label="−" small kind="secondary" onPress={() => bump(k, -1)} />
          <Text style={st.stepVal}>{sb[k]}</Text>
          <Button label="+" small kind="secondary" onPress={() => bump(k, 1)} />
        </View>
      ))}
      <ButtonRow>
        {game.status !== 'final' ? (
          <Button label="Mark final" onPress={() => { setGameStatus(game.id, 'final'); setOpen(false); }} />
        ) : null}
        <Button label="Done" kind="secondary" onPress={() => setOpen(false)} />
      </ButtonRow>
    </Card>
  );
}

function LineupCard({
  title,
  lineup,
  byId,
  pitchers,
}: {
  title: string;
  lineup: Map<number, { playerId: Id; position?: string }>;
  byId: Map<Id, Player>;
  pitchers: (Player | undefined)[];
}) {
  const spots = [...lineup.keys()].sort((a, b) => a - b);
  return (
    <>
      <SectionHeader title={title} />
      <Card>
        {spots.map((spot, i) => {
          const slot = lineup.get(spot)!;
          const p = byId.get(slot.playerId);
          return (
            <ListRow
              key={spot}
              last={i === spots.length - 1 && pitchers.length === 0}
              left={<Text style={st.spot}>{spot}</Text>}
              title={playerName(p) || 'Unknown'}
              subtitle={[p?.number ? `#${p.number}` : '', slot.position].filter(Boolean).join(' · ') || undefined}
            />
          );
        })}
        {pitchers.length ? (
          <ListRow
            last
            left={<Jersey number="P" />}
            title={pitchers.map((p) => playerName(p) || 'Unknown').join(' → ')}
            subtitle={pitchers.length > 1 ? 'Pitchers' : 'Starting pitcher'}
          />
        ) : null}
      </Card>
    </>
  );
}

const st = StyleSheet.create({
  matchup: { flexDirection: 'row', alignItems: 'center' },
  at: { fontSize: 18, color: palette.inkSoft, marginHorizontal: 8 },
  tag: { fontSize: 11, fontWeight: '700', color: palette.inkSoft, letterSpacing: 0.6 },
  team: { fontSize: 17, fontWeight: '700', color: palette.ink, textAlign: 'center', marginTop: 2 },
  runs: { fontSize: 34, fontWeight: '800', color: palette.ink, marginTop: 4 },
  meta: { fontSize: 14, color: palette.inkSoft },
  spot: { width: 28, fontSize: 18, fontWeight: '700', color: palette.inkSoft, textAlign: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  stepVal: { width: 36, textAlign: 'center', fontSize: 20, fontWeight: '700' },
});
