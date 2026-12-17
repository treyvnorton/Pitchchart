/**
 * PLACEHOLDER owned by the stat reports work stream, which replaces this file
 * with the real player stats (same export name and props).
 */
import { Text, View } from 'react-native';

export function PlayerStatsSection(_props: { playerId: string; teamId: string }) {
  return (
    <View style={{ padding: 16, alignItems: 'center' }}>
      <Text style={{ color: '#5E6670' }}>Stats and tendencies appear here.</Text>
    </View>
  );
}
