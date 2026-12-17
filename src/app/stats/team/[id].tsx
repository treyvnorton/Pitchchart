import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { Colors } from '@/constants/theme';
import { useRecord } from '@/data/store';
import { TeamStatsView } from '@/features/stats/TeamStatsView';

export default function TeamStatsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const team = useRecord('teams', id);
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: Colors.light.background }}>
      <Stack.Screen options={{ title: team?.name ?? 'Team stats' }} />
      <TeamStatsView teamId={id} />
    </ScrollView>
  );
}
