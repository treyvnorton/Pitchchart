import { useLocalSearchParams } from 'expo-router';

import { GameDetailScreen } from '@/features/schedule/GameDetailScreen';

/** Game page (details, lineups, next step). The chart itself is /game/[id]. */
export default function GameDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GameDetailScreen gameId={id} />;
}
