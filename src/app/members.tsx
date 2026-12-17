import { Stack } from 'expo-router';

import { MembersScreen } from '@/features/account/MembersScreen';

export default function MembersRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Staff, players & fans' }} />
      <MembersScreen />
    </>
  );
}
