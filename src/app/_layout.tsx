import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ensureOurTeam } from '@/data/repo';
import { flush, loadStore, useStoreLoaded } from '@/data/store';
import { initAccount, refreshMembership } from '@/sync/account';
import { syncEngine } from '@/sync/engine';

export default function RootLayout() {
  const loaded = useStoreLoaded();
  useEffect(() => {
    // Load this device's data first (works offline), then resume the login and sync.
    loadStore().then(async () => {
      await initAccount();
      ensureOurTeam();
    });
    // Save pending writes right away when the app goes to the background or the page closes.
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') void flush();
      else {
        // Back in front: catch up, and notice approvals or access changes.
        void syncEngine.syncNow();
        void refreshMembership();
      }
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
            <Stack.Screen name="account" options={{ title: 'Account' }} />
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
