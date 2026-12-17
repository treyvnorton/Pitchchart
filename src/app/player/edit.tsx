import { useLocalSearchParams } from 'expo-router';

import { PlayerFormScreen } from '@/features/roster/PlayerFormScreen';

/** Add a player (?teamId=, optional ?seasonId=) or edit one (?id=). */
export default function PlayerEditRoute() {
  const { id, teamId, seasonId } = useLocalSearchParams<{ id?: string; teamId?: string; seasonId?: string }>();
  return <PlayerFormScreen playerId={id} teamId={teamId} seasonId={seasonId} />;
}
