import { useLocalSearchParams } from 'expo-router';

import { TeamFormScreen } from '@/features/teams/TeamFormScreen';

/** Add an opponent (no id) or edit a team (?id=). */
export default function TeamEditRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <TeamFormScreen teamId={id} />;
}
