import { router } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { ensureOurTeam, setScoreboard, defaultScoreboard } from '@/data/repo';
import { useTable } from '@/data/store';
import { hasSampleData, loadSampleData, removeSampleData } from '@/features/stats/sampleData';
import { TeamStatsView } from '@/features/stats/TeamStatsView';
import { Chip } from '@/features/stats/ui';
import { useAccess } from '@/sync/access';

/** Stats tab: our team's reports, with opponents one tap away. */
export default function StatsScreen() {
  const teams = useTable('teams');
  const access = useAccess();
  const games = useTable('games');
  const ourTeam = useMemo(() => teams.find((t) => t.isOurs), [teams]);
  const opponents = useMemo(
    () => teams.filter((t) => !t.isOurs && !t.scrimmageOf && games.some((g) => g.opponentId === t.id)).sort((a, b) => a.name.localeCompare(b.name)),
    [teams, games],
  );
  const hasBullpens = useTable('bullpens').length > 0;
  const sample = useMemo(() => games.some((g) => g.id.startsWith('sample-')), [games]);

  const load = () => {
    const team = ensureOurTeam();
    loadSampleData(team, (gameId, s) => setScoreboard({ ...defaultScoreboard(gameId), ...s, inning: 7, half: 'bottom' }));
  };
  const clear = () => {
    const go = () => removeSampleData();
    if (Platform.OS === 'web') go();
    else Alert.alert('Remove sample data?', 'Removes the sample teams, players, seasons and games. Your own data stays.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: go },
    ]);
  };

  if (!ourTeam) return null;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: Colors.light.background }}>
      <TeamStatsView
        teamId={ourTeam.id}
        header={
          <View>
            {hasBullpens ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.opps}>
                <Text style={st.oppsLabel}>Reports</Text>
                <Chip label="Bullpen report" onPress={() => router.push('/stats/bullpen')} />
              </ScrollView>
            ) : null}
            {access.scouting && opponents.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.opps}>
                <Text style={st.oppsLabel}>Opponents</Text>
                {opponents.map((t) => (
                  <Chip key={t.id} label={t.name} onPress={() => router.push(`/stats/team/${t.id}`)} />
                ))}
              </ScrollView>
            )}
          </View>
        }
      />
      {access.editor ? (
      <View style={st.sample}>
        {sample || hasSampleData() ? (
          <Pressable onPress={clear}>
            <Text style={st.sampleText}>Remove sample data</Text>
          </Pressable>
        ) : (
          <Pressable onPress={load} style={st.sampleBtn}>
            <Text style={st.sampleBtnText}>Load sample games to preview reports</Text>
          </Pressable>
        )}
      </View>
      ) : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  opps: { paddingHorizontal: 16, paddingTop: 10, gap: 6, alignItems: 'center' },
  oppsLabel: { color: Colors.light.textSecondary, fontWeight: '700', fontSize: 12, marginRight: 4 },
  sample: { alignItems: 'center', paddingVertical: 24 },
  sampleText: { color: Colors.light.danger, fontWeight: '600' },
  sampleBtn: { paddingVertical: 12, paddingHorizontal: 18, borderRadius: 10, backgroundColor: Colors.light.accent },
  sampleBtnText: { color: '#fff', fontWeight: '700' },
});
