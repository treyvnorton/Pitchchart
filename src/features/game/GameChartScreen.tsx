import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

/** Placeholder; the in-game chart is being built in this module. */
export function GameChartScreen({ gameId }: { gameId: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Text>Pitch chart for game {gameId}</Text>
      <Pressable onPress={() => router.back()}>
        <Text style={{ color: 'blue', marginTop: 12 }}>Back</Text>
      </Pressable>
    </View>
  );
}
