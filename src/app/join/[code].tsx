import { Stack, useLocalSearchParams } from 'expo-router';

import { JoinScreen } from '@/features/account/JoinScreen';

/** Opened from a team link: pitchchart://join/<code> */
export default function JoinRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Join team' }} />
      <JoinScreen code={String(code ?? '').toLowerCase()} />
    </>
  );
}
