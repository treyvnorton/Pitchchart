/**
 * Player page, for our players and opponents alike: who they are, their
 * seasons and games with us, then their stats (from the stats work stream).
 */
import { router, Stack } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { playerName } from '@/data/repo';
import { useRecord, useTable } from '@/data/store';
import type { Id } from '@/data/types';
import { confirm } from '@/features/common/confirm';
import { formatDay } from '@/features/common/format';
import { Badge, Button, ButtonRow, Card, EmptyState, Jersey, ListRow, Screen, SectionHeader, palette } from '@/features/common/ui';
import { PlayerStatsSection } from '@/features/stats/PlayerStatsSection';
import { addToSeason, removeFromSeason, setPlayerActive } from '@/features/teams/actions';
import { useActiveSeason, useSeasons, useTeamsById } from '@/features/teams/hooks';
import { matchupTitle } from '@/features/schedule/logic';
import { BullpenList } from '@/features/bullpen/BullpenList';

const BATS = { L: 'Left', R: 'Right', S: 'Switch' } as const;
const THROWS = { L: 'Left', R: 'Right' } as const;

export function PlayerScreen({ playerId }: { playerId: Id }) {
  const p = useRecord('players', playerId);
  const team = useRecord('teams', p?.teamId);
  const entries = useTable('rosterEntries');
  const seasons = useSeasons();
  const active = useActiveSeason();
  const games = useTable('games');
  const slots = useTable('lineupSlots');
  const apps = useTable('pitchingAppearances');
  const bullpens = useTable('bullpens');
  const hasBullpens = bullpens.some((b) => b.pitcherId === playerId);
  const teams = useTeamsById();

  const myEntries = useMemo(() => entries.filter((e) => e.playerId === playerId), [entries, playerId]);
  const gameIds = useMemo(() => {
    const ids = new Set<Id>();
    for (const s of slots) if (s.playerId === playerId) ids.add(s.gameId);
    for (const a of apps) if (a.pitcherId === playerId) ids.add(a.gameId);
    return ids;
  }, [slots, apps, playerId]);
  const myGames = useMemo(
    () => games.filter((g) => gameIds.has(g.id)).sort((a, b) => b.date.localeCompare(a.date)),
    [games, gameIds],
  );

  if (!p || !team) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Player' }} />
        <EmptyState title="Player not found" />
      </Screen>
    );
  }

  const onActive = active && myEntries.some((e) => e.seasonId === active.id);
  const seasonName = (id: Id) => seasons.find((s) => s.id === id)?.name ?? 'Season';

  return (
    <Screen>
      <Stack.Screen options={{ title: playerName(p) || 'Player' }} />
      <Card style={{ paddingVertical: 16 }}>
        <View style={st.head}>
          <Jersey number={p.number} muted={!p.active} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={st.name}>{playerName(p) || 'Unnamed player'}</Text>
            <Text style={st.sub}>
              {team.name}
              {p.positions.length ? ` · ${p.positions.join(', ')}` : ''}
            </Text>
          </View>
          {!p.active ? <Badge label="Inactive" /> : null}
        </View>
        <View style={st.facts}>
          <Fact label="Bats" value={p.bats ? BATS[p.bats] : '—'} />
          <Fact label="Throws" value={p.throws ? THROWS[p.throws] : '—'} />
          <Fact label="Games" value={String(myGames.length)} />
        </View>
        {p.notes ? <Text style={st.notes}>{p.notes}</Text> : null}
      </Card>
      <ButtonRow>
        <Button label="Edit" kind="secondary" onPress={() => router.push({ pathname: '/player/edit', params: { id: p.id } })} />
        {team.isOurs && active && p.active ? (
          onActive ? (
            <Button
              label={`Remove from ${active.name}`}
              kind="secondary"
              onPress={() => confirm('Remove from season?', `${playerName(p)} stays on the team with all stats; they just leave the ${active.name} roster.`, () => removeFromSeason(p.id, active.id))}
            />
          ) : (
            <Button label={`Add to ${active.name}`} kind="secondary" onPress={() => addToSeason(p.id, active.id)} />
          )
        ) : null}
        <Button
          label={p.active ? 'Deactivate' : 'Reactivate'}
          kind={p.active ? 'danger' : 'secondary'}
          onPress={() => setPlayerActive(p.id, !p.active)}
        />
        {!team.isOurs ? <Button label="Team page" kind="ghost" onPress={() => router.push(`/team/${team.id}`)} /> : null}
      </ButtonRow>

      <SectionHeader title="Stats" />
      <Card>
        <PlayerStatsSection playerId={p.id} teamId={team.id} />
      </Card>

      {team.isOurs && hasBullpens ? (
        <>
          <BullpenList pitcherId={p.id} max={5} />
          <Button label="Bullpen report" kind="ghost" onPress={() => router.push(`/stats/bullpen/${p.id}`)} />
        </>
      ) : null}

      {team.isOurs ? (
        <>
          <SectionHeader title="Seasons" />
          <Card>
            {myEntries.length ? (
              myEntries
                .map((e) => ({ e, s: seasons.find((x) => x.id === e.seasonId) }))
                .sort((a, b) => (b.s?.startDate ?? '').localeCompare(a.s?.startDate ?? ''))
                .map(({ e }, i, arr) => (
                  <ListRow
                    key={e.id}
                    last={i === arr.length - 1}
                    title={seasonName(e.seasonId)}
                    right={<Text style={st.num}>{e.number ? `#${e.number}` : ''}</Text>}
                    onPress={() => router.push(`/season/${e.seasonId}`)}
                  />
                ))
            ) : (
              <ListRow last title="Not on any season roster" />
            )}
          </Card>
        </>
      ) : null}

      <SectionHeader title="Games" />
      <Card>
        {myGames.length ? (
          myGames.slice(0, 25).map((g, i, arr) => (
            <ListRow
              key={g.id}
              last={i === arr.length - 1}
              title={matchupTitle(g, teams.get(g.opponentId)?.name)}
              subtitle={formatDay(g.date)}
              onPress={() => router.push(`/schedule/${g.id}`)}
            />
          ))
        ) : (
          <ListRow last title="No games yet" />
        )}
      </Card>
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={st.factLabel}>{label}</Text>
      <Text style={st.factValue}>{value}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 22, fontWeight: '700', color: palette.ink },
  sub: { fontSize: 14, color: palette.inkSoft, marginTop: 2 },
  facts: { flexDirection: 'row', marginTop: 14 },
  factLabel: { fontSize: 12, fontWeight: '700', color: palette.inkSoft, letterSpacing: 0.4 },
  factValue: { fontSize: 16, fontWeight: '600', color: palette.ink, marginTop: 2 },
  notes: { marginTop: 12, fontSize: 14, color: palette.ink },
  num: { fontSize: 15, fontWeight: '700', color: palette.inkSoft },
});
