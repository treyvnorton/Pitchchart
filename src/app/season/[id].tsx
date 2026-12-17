import { useLocalSearchParams } from 'expo-router';

import { SeasonScreen } from '@/features/teams/SeasonScreen';

export default function SeasonRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SeasonScreen seasonId={id} />;
}
