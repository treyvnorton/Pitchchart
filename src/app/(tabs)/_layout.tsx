import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { Colors } from '@/constants/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const icon =
  (name: IconName) =>
  ({ color, size }: { color: unknown; size: number }) => (
    <Ionicons name={name} color={color as string} size={size} />
  );

/** The five main areas from the spec: Games, Roster, Opponents, Stats, Settings. */
export default function TabLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: Colors.light.accent }}>
      <Tabs.Screen name="index" options={{ title: 'Games', tabBarIcon: icon('baseball-outline') }} />
      <Tabs.Screen name="roster" options={{ title: 'Roster', tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="opponents" options={{ title: 'Opponents', tabBarIcon: icon('shield-outline') }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats', tabBarIcon: icon('stats-chart-outline') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings-outline') }} />
    </Tabs>
  );
}
