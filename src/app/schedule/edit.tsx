import { useLocalSearchParams } from 'expo-router';

import { GameFormScreen } from '@/features/schedule/GameFormScreen';

/** Schedule a game (no id) or edit one (?id=). Optional ?seasonId= / ?opponentId= presets. */
export default function GameEditRoute() {
  const { id, seasonId, opponentId } = useLocalSearchParams<{ id?: string; seasonId?: string; opponentId?: string }>();
  return <GameFormScreen gameId={id} seasonId={seasonId} opponentId={opponentId} />;
}
