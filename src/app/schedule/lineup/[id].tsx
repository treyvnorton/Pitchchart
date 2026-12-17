import { useLocalSearchParams } from 'expo-router';

import { LineupSetupScreen } from '@/features/schedule/LineupSetupScreen';

/** Pre-game setup: both lineups and starting pitchers. */
export default function LineupRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LineupSetupScreen gameId={id} />;
}
