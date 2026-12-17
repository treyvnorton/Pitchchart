import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { Colors } from '@/constants/theme';
import { ScoutingReportView } from '@/features/stats/ScoutingReportView';

export default function ScoutingReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: Colors.light.background }}>
      <Stack.Screen options={{ title: 'Scouting report' }} />
      <ScoutingReportView opponentId={id} />
    </ScrollView>
  );
}
