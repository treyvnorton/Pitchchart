import { useLocalSearchParams } from 'expo-router';

import { SeasonFormScreen } from '@/features/teams/SeasonFormScreen';

/** New season (no id) or edit one (?id=). */
export default function SeasonEditRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <SeasonFormScreen seasonId={id} />;
}
