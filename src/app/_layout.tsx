import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ensureOurTeam } from '@/data/repo';
import { flush, loadStore, useStoreLoaded } from '@/data/store';

export default function RootLayout() {
  const loaded = useStoreLoaded();
  useEffect(() => {
    loadStore().then(() => ensureOurTeam());
    // Save pending writes right away when the app goes to the background or the page closes.
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') void flush();
    });
    const onUnload = () => void flush();
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('pagehide', onUnload);
    return () => {
      sub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.removeEventListener('pagehide', onUnload);
    };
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
