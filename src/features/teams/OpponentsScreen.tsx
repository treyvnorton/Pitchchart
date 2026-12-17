/** Opponents tab: every team we have built a roster for, with our record against them. */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useSettings, useTable } from '@/data/store';
import { formatDay } from '@/features/common/format';
import { Button, ButtonRow, Card, EmptyState, Field, ListRow, Screen, Title } from '@/features/common/ui';
import { isPlaceholder } from '@/features/roster/logic';
import { computeRecord, formatRecord, sortGames } from '@/features/schedule/logic';
import { scoreFrom, useOpponents } from './hooks';

export function OpponentsScreen() {
  const opponents = useOpponents();
  const games = useTable('games');
  const players = useTable('players');
  const { scoreboards } = useSettings();
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return opponents
      .filter((o) => !s || o.name.toLowerCase().includes(s) || o.shortName.toLowerCase().includes(s))
      .map((o) => {
        const vs = games.filter((g) => g.opponentId === o.id);
        const rec = computeRecord(vs, (g) => scoreFrom(scoreboards, g));
        const last = sortGames(vs.filter((g) => g.status !== 'scheduled'), 'desc')[0];
        const next = sortGames(vs.filter((g) => g.status === 'scheduled'))[0];
        const count = players.filter((p) => p.teamId === o.id && p.active && !isPlaceholder(p)).length;
        return { o, rec, last, next, count };
      });
  }, [opponents, games, players, scoreboards, q]);

  return (
    <Screen>
      <Title sub="Rosters you build once and reuse every time you play them">Opponents</Title>
      <ButtonRow>
        <Button label="+ Add opponent" testID="add-opponent" onPress={() => router.push('/team/edit')} />
      </ButtonRow>
      <View style={{ height: 12 }} />
      {opponents.length > 8 ? <Field label="Search" value={q} onChangeText={setQ} placeholder="Team name" /> : null}
      {opponents.length === 0 ? (
        <EmptyState
          title="No opponents yet"
          body="Add a team here, or create one while scheduling a game. Their players and stats carry over to every rematch."
        />
      ) : (
        <Card>
          {rows.map(({ o, rec, last, next, count }, i) => (
            <ListRow
              key={o.id}
              last={i === rows.length - 1}
              title={o.name}
              subtitle={[
                `${count} player${count === 1 ? '' : 's'}`,
                rec.played ? `Record vs ${formatRecord(rec)}` : 'Not played yet',
                next ? `Next ${formatDay(next.date)}` : last ? `Last ${formatDay(last.date)}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
              onPress={() => router.push(`/team/${o.id}`)}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}
