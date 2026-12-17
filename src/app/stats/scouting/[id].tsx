import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { Colors } from '@/constants/theme';
import { ScoutingReportView } from '@/features/stats/ScoutingReportView';
import { Empty } from '@/features/stats/ui';
import { useAccess } from '@/sync/access';

export default function ScoutingReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const access = useAccess();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: Colors.light.background }}>
      <Stack.Screen options={{ title: 'Scouting report' }} />
      {access.scouting ? <ScoutingReportView opponentId={id} /> : <Empty text={`Scouting reports are hidden. ${access.hiddenNote}`} />}
    </ScrollView>
  );
}
