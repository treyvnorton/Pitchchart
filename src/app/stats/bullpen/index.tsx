import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { BullpenReportView } from '@/features/bullpen/BullpenReportView';

/** Bullpen report for the whole staff. */
export default function StaffBullpenReport() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: Colors.light.background }}>
      <Stack.Screen options={{ title: 'Bullpen report' }} />
      <BullpenReportView />
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}
