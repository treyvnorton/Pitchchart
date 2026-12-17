import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ensureOurTeam } from '@/data/repo';
import { loadStore, useStoreLoaded } from '@/data/store';

export default function RootLayout() {
  const loaded = useStoreLoaded();
  useEffect(() => {
    loadStore().then(() => ensureOurTeam());
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {loaded ? (
          <Stack screenOptions={{ headerBackTitle: 'Back' }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            {/* The in-game chart is full screen with no tab bar. */}
            <Stack.Screen name="game/[id]" options={{ headerShown: false, gestureEnabled: false }} />
          </Stack>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator />
          </View>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
