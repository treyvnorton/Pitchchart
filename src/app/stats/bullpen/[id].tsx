import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { playerName } from '@/data/repo';
import { useRecord } from '@/data/store';
import { BullpenReportView } from '@/features/bullpen/BullpenReportView';

/** One pitcher's bullpen report. */
export default function PitcherBullpenReport() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const player = useRecord('players', id);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: Colors.light.background }}>
      <Stack.Screen options={{ title: `Bullpens: ${playerName(player) || 'Pitcher'}` }} />
      <BullpenReportView pitcherId={id} />
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}
