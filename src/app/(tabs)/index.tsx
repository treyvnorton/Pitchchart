import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useTable } from '@/data/store';
import { quickCreateGame } from '@/features/game/setup';

/**
 * Games list (simple version). The schedule work stream replaces this with
 * the full schedule; "Open chart" goes to /game/[id].
 */
export default function GamesScreen() {
  const games = useTable('games');
  const teams = useTable('teams');
  const sorted = useMemo(() => [...games].sort((a, b) => b.date.localeCompare(a.date)), [games]);
  const teamName = (id: string) => teams.find((t) => t.id === id)?.name ?? 'Opponent';

  return (
    <View style={{ flex: 1 }}>
      <Pressable
        style={styles.newBtn}
        onPress={() => {
          const g = quickCreateGame();
          router.push(`/game/${g.id}`);
        }}>
        <Text style={styles.newText}>+ New game (quick start)</Text>
      </Pressable>
      <FlatList
        data={sorted}
        keyExtractor={(g) => g.id}
        ListEmptyComponent={<Text style={styles.empty}>No games yet.</Text>}
        renderItem={({ item }) => (
          <Pressable style={styles.row} onPress={() => router.push(`/game/${item.id}`)}>
            <Text style={styles.title}>
              {item.homeAway === 'home' ? 'vs' : '@'} {teamName(item.opponentId)}
            </Text>
            <Text style={styles.sub}>
              {item.date} · {item.status.replace('_', ' ')}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  newBtn: { margin: 16, padding: 14, borderRadius: 10, backgroundColor: Colors.light.accent, alignItems: 'center' },
  newText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  row: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#ccc' },
  title: { fontSize: 16, fontWeight: '600' },
  sub: { color: '#666', marginTop: 2 },
  empty: { textAlign: 'center', marginTop: 40, color: '#666' },
});
