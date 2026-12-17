import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useRecord } from '@/data/store';
import { PlayerStatsSection } from '@/features/stats/PlayerStatsSection';

/**
 * Stats-only player page reached from report tables. The full player page
 * (bio, roster history, edit) lives at /player/[id] and embeds the same
 * PlayerStatsSection.
 */
export default function PlayerStatsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const player = useRecord('players', id);
  const team = useRecord('teams', player?.teamId);
  if (!player) return null;
  const name = [player.firstName, player.lastName].filter(Boolean).join(' ');
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: Colors.light.background }}>
      <Stack.Screen options={{ title: name }} />
      <View style={st.head}>
        <Text style={st.name}>
          {player.number ? `#${player.number} ` : ''}
          {name}
        </Text>
        <Text style={st.sub}>
          {team?.name ?? ''} · B/T {player.bats ?? '?'}/{player.throws ?? '?'}
          {player.positions.length ? ` · ${player.positions.join(', ')}` : ''}
        </Text>
      </View>
      <PlayerStatsSection playerId={player.id} teamId={player.teamId} />
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  name: { fontSize: 22, fontWeight: '700' },
  sub: { color: Colors.light.textSecondary, marginTop: 2 },
});
