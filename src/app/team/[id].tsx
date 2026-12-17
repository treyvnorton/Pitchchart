import { useLocalSearchParams } from 'expo-router';

import { TeamScreen } from '@/features/teams/TeamScreen';

/** Team page (opponent roster and record, or our team's seasons). */
export default function TeamRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TeamScreen teamId={id} />;
}
