import { useLocalSearchParams } from 'expo-router';

import { GameChartScreen } from '@/features/game/GameChartScreen';

/** In-game pitch chart (full screen, no tab bar). */
export default function GameRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GameChartScreen gameId={id} />;
}
