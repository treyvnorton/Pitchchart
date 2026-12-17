import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { Colors } from '@/constants/theme';
import { GameReportView } from '@/features/stats/GameReportView';

export default function GameReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: Colors.light.background }}>
      <Stack.Screen options={{ title: 'Game report' }} />
      <GameReportView gameId={id} />
    </ScrollView>
  );
}
