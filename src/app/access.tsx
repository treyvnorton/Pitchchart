import { Stack } from 'expo-router';

import { AccessScreen } from '@/features/account/AccessScreen';

export default function AccessRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Access' }} />
      <AccessScreen />
    </>
  );
}
