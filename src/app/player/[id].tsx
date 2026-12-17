import { useLocalSearchParams } from 'expo-router';

import { PlayerScreen } from '@/features/roster/PlayerScreen';

/** Player page for our players and opponents alike. */
export default function PlayerRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PlayerScreen playerId={id} />;
}
