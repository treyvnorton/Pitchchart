/**
 * The current hitter's spray chart, opened from the field button beside the
 * earlier at-bats. Toggle: all time, this game, or against the pitcher now on
 * the mound. Reuses the Stats spray chart.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

import { Colors, Paper } from '@/constants/theme';
import { playerName } from '@/data/repo';
import type { Id, Player } from '@/data/types';
import { SprayChart } from '@/features/stats/SprayChart';
import { useDerivedStats } from '@/features/stats/useStats';
import { sprayChart } from '@/stats/reports';
import { Popup } from './popups';

type Scope = 'all' | 'game' | 'pitcher';

export function HitterSprayPopup({
  batter,
  gameId,
  pitcher,
  onClose,
}: {
  batter: Player;
  gameId: Id;
  pitcher?: Player;
  onClose: () => void;
}) {
  const [scope, setScope] = useState<Scope>('all');
  const d = useDerivedStats();
  const { width, height } = useWindowDimensions();
  const points = useMemo(() => {
    const rows = d.paRows.filter(
      (r) =>
        r.batter.id === batter.id &&
        (scope === 'all' || (scope === 'game' ? r.game.id === gameId : r.pitcher.id === pitcher?.id)),
    );
    return sprayChart(rows).points;
  }, [d, batter.id, gameId, pitcher?.id, scope]);
  const size = Math.max(240, Math.min(480, width - 80, (height - 260) * 1.6));
  const scopes: [Scope, string][] = [
    ['all', 'All time'],
    ['game', 'This game'],
    ['pitcher', pitcher ? `vs ${playerName(pitcher) || 'this pitcher'}` : 'vs current pitcher'],
  ];
  return (
    <Popup title={`${playerName(batter) || 'Hitter'} · spray chart`} onClose={onClose} wide>
      <View style={styles.toggle}>
        {scopes.map(([k, label]) => (
          <Pressable
            key={k}
            testID={`spray-${k}`}
            onPress={() => setScope(k)}
            style={[styles.seg, scope === k && styles.segOn]}
            accessibilityState={{ selected: scope === k }}>
            <Text style={[styles.segText, scope === k && { color: '#fff' }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      {points.length ? (
        <SprayChart points={points} size={size} />
      ) : (
        <Text style={styles.empty}>No balls in play charted {scope === 'all' ? 'yet' : scope === 'game' ? 'this game' : 'against this pitcher'}.</Text>
      )}
    </Popup>
  );
}

/** Small baseball-field icon button. */
export function SprayButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      testID="spray-button"
      accessibilityRole="button"
      accessibilityLabel="Hitter spray chart"
      style={({ pressed }) => [styles.btn, pressed && { opacity: 0.6 }]}>
      <Svg width={34} height={30} viewBox="0 0 34 30" pointerEvents="none">
        <Path d="M 17 28 L 3 14 A 19.8 19.8 0 0 1 31 14 Z" fill="#e6f1e1" stroke={Paper.ink} strokeWidth={1.6} />
        <Polygon points="17,28 23,22 17,16 11,22" fill="#f3ebdc" stroke={Paper.ink} strokeWidth={1.2} />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  seg: { flex: 1, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 8, borderWidth: 1.5, borderColor: Paper.ink, alignItems: 'center' },
  segOn: { backgroundColor: Colors.light.accent, borderColor: Colors.light.accent },
  segText: { fontWeight: '700', fontSize: 14, color: Paper.ink },
  empty: { textAlign: 'center', color: '#666', paddingVertical: 30 },
  btn: { borderWidth: 1.5, borderColor: Paper.ink, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 5, alignSelf: 'flex-start', marginLeft: 'auto' },
});
