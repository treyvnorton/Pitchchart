/**
 * This batter's earlier at-bats in the game, shown beside Undo: the pitch
 * sequence, the final pitch circled green (successful at-bat for the hitter)
 * or red (unsuccessful), and the outcome after it. A thin dashed line
 * marks a pitching change between at-bats.
 */
import { StyleSheet, Text, View } from 'react-native';

import { Paper } from '@/constants/theme';
import { PA_RESULT_SHORT } from '@/data/pitchTypes';
import type { PAResult, Pitch } from '@/data/types';
import type { SquareView } from './sheetView';

/** Results that count as a win for the hitter (reached safely with credit). */
const HITTER_WINS: PAResult[] = ['1B', '2B', '3B', 'HR', 'BB', 'IBB', 'HBP', 'CI'];

export function hitterWon(result: PAResult): boolean {
  return HITTER_WINS.includes(result);
}

/** Pitcher who finished an at-bat. */
function pitcherOf(sq: SquareView): string | undefined {
  return sq.pa?.pitcherId ?? sq.pitches[sq.pitches.length - 1]?.pitcherId;
}

const isBall = (p: Pitch) => p.result === 'B' || p.result === 'HB';

/** Inning label, e.g. 1st, 2nd, 3rd, 4th. */
function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}

const GREEN = '#1e8e3e';
const RED = '#c62828';

export function PriorAtBats({
  priors,
  currentPitcherId,
}: {
  priors: SquareView[];
  /** Pitcher now on the mound; a dashed line marks a change since the last at-bat. */
  currentPitcherId?: string;
}) {
  const done = priors.filter((p) => p.pa?.result);
  if (done.length === 0) return null;
  return (
    <View style={styles.box} accessibilityLabel="Earlier at-bats this game">
      <Text style={styles.label}>
        EARLIER AT-BATS · <Text style={styles.legendStrike}>STRIKE</Text> · <Text style={styles.legendBall}>BALL</Text>
      </Text>
      {done.map((sq, idx) => {
        const pa = sq.pa!;
        const prev = done[idx - 1];
        const newPitcher = !!prev && pitcherOf(prev) !== pitcherOf(sq);
        const result = pa.result!;
        const neutral = result === 'OUT_ON_BASES';
        // Green when the hitter succeeded, red when they didn't (either team).
        const good = hitterWon(result);
        const ring = neutral ? '#999' : good ? GREEN : RED;
        const last = sq.pitches.length - 1;
        return (
          <View key={pa.id}>
            {newPitcher ? <View style={styles.dash} accessibilityLabel="New pitcher" /> : null}
            <View style={styles.line}>
            <Text style={styles.inn}>{ordinal(pa.inning)}</Text>
            {sq.pitches.map((p, i) =>
              i === last ? (
                <View key={p.id} style={[styles.ring, { borderColor: ring }]}>
                  <Text style={[styles.pitch, isBall(p) ? styles.ball : null]}>{p.type}</Text>
                </View>
              ) : (
                <Text key={p.id} style={[styles.pitch, isBall(p) ? styles.ball : null]}>
                  {p.type}
                </Text>
              ),
            )}
            <Text style={[styles.result, { color: ring }]}>
              {result === 'KL' ? 'Kʟ' : PA_RESULT_SHORT[result]}
              {pa.notation ? ` ${pa.notation}` : ''}
            </Text>
            </View>
          </View>
        );
      })}
      {currentPitcherId && pitcherOf(done[done.length - 1]) !== currentPitcherId ? (
        <View style={styles.dash} accessibilityLabel="New pitcher" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, minWidth: 150, gap: 2, alignSelf: 'center' },
  label: { fontSize: 9, fontWeight: '800', color: Paper.label, letterSpacing: 0.5 },
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  inn: { fontSize: 10, color: '#888', width: 26 },
  pitch: { fontSize: 13, fontWeight: '700', color: Paper.pen },
  ball: { color: '#9db0d3', fontWeight: '500' },
  legendStrike: { color: Paper.pen },
  legendBall: { color: '#9db0d3' },
  ring: { borderWidth: 2, borderRadius: 12, paddingHorizontal: 4, paddingVertical: 0 },
  dash: { borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#888', marginVertical: 3 },
  result: { fontSize: 13, fontWeight: '800', marginLeft: 2 },
});
