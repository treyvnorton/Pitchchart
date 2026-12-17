import { Stack } from 'expo-router';

import { AccountScreen } from '@/features/account/AccountScreen';

export default function AccountRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Account' }} />
      <AccountScreen />
    </>
  );
}
