/**
 * Spray chart drawn the same way the chart's field diagram draws a ball in
 * play: dashed straight line for bunts and ground balls, solid straight line
 * for line drives, an arc for fly balls. Hits in blue, outs in gray.
 *
 * Field coordinates match the shared model: home plate (0,0), y toward center
 * field, fence radius 1, foul lines at 45 degrees.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import type { BattedBallType } from '@/data/types';
import { BATTED_BALL_LABELS, BATTED_BALL_TYPES, fmtPct } from '@/stats/metrics';
import type { SprayPoint } from '@/stats/reports';

import { Chip } from './ui';

const HIT = Colors.light.accent;
const OUT = '#8a8f98';

export function SprayChart({ points, size: sizeProp }: { points: SprayPoint[]; size?: number }) {
  const { width } = useWindowDimensions();
  const size = sizeProp ?? Math.max(280, Math.min(560, width - 32));
  const [types, setTypes] = useState<BattedBallType[]>([]);
  const [hitsOnly, setHitsOnly] = useState<'all' | 'hits' | 'outs'>('all');
  const shown = useMemo(
    () =>
      points.filter(
        (p) =>
          (types.length === 0 || types.includes(p.type)) &&
          (hitsOnly === 'all' || (hitsOnly === 'hits' ? p.isHit : !p.isHit)),
      ),
    [points, types, hitsOnly],
  );

  const W = size;
  const scale = W * 0.47;
  // Room for the fence plus home runs that land beyond it.
  const H = scale * 1.18 + 20;
  const hx = W / 2;
  const hy = H - 12;
  const X = (x: number) => hx + x * scale;
  const Y = (y: number) => hy - y * scale;

  const pole = Math.SQRT1_2;
  const fence = `M ${X(-pole)} ${Y(pole)} A ${scale} ${scale} 0 0 1 ${X(pole)} ${Y(pole)}`;
  const grass = 0.5;
  const infieldArc = `M ${X(-grass * pole)} ${Y(grass * pole)} A ${grass * scale} ${grass * scale} 0 0 1 ${X(grass * pole)} ${Y(grass * pole)}`;
  const b = 0.21;
  const diamond = `${X(0)},${Y(0)} ${X(b)},${Y(b)} ${X(0)},${Y(b * 2)} ${X(-b)},${Y(b)}`;

  // Pull / center / opposite split (from the batter's side is ambiguous for a team chart, so by field).
  const fieldSplit = useMemo(() => {
    let lf = 0;
    let cf = 0;
    let rf = 0;
    for (const p of shown) {
      const deg = (Math.atan2(p.x, p.y) * 180) / Math.PI;
      if (deg < -15) lf++;
      else if (deg > 15) rf++;
      else cf++;
    }
    const n = shown.length;
    return { lf: n ? lf / n : null, cf: n ? cf / n : null, rf: n ? rf / n : null };
  }, [shown]);

  return (
    <View>
      <View style={st.chips}>
        {BATTED_BALL_TYPES.map((t) => (
          <Chip
            key={t}
            label={BATTED_BALL_LABELS[t]}
            on={types.includes(t)}
            onPress={() => setTypes(types.includes(t) ? types.filter((x) => x !== t) : [...types, t])}
          />
        ))}
        <Chip
          label={hitsOnly === 'all' ? 'Hits + outs' : hitsOnly === 'hits' ? 'Hits only' : 'Outs only'}
          on={hitsOnly !== 'all'}
          onPress={() => setHitsOnly(hitsOnly === 'all' ? 'hits' : hitsOnly === 'hits' ? 'outs' : 'all')}
        />
      </View>
      <View style={{ alignItems: 'center' }}>
        <Svg width={W} height={H}>
          <Path d={`${fence} L ${X(0)} ${Y(0)} Z`} fill="#eef5ea" stroke="#9bb58f" strokeWidth={1.5} />
          <Path d={`${infieldArc} L ${X(0)} ${Y(0)} Z`} fill="#f3ebdc" stroke="none" />
          <Polygon points={diamond} fill="#eef5ea" stroke="#c9b48f" strokeWidth={1} />
          <Line x1={X(0)} y1={Y(0)} x2={X(-pole)} y2={Y(pole)} stroke="#bbb" strokeWidth={1} />
          <Line x1={X(0)} y1={Y(0)} x2={X(pole)} y2={Y(pole)} stroke="#bbb" strokeWidth={1} />
          {shown.map((p) => {
            const color = p.isHit ? HIT : OUT;
            const x2 = X(p.x);
            const y2 = Y(p.y);
            if (p.type === 'fly') {
              // Arc: control point lifted perpendicular to the line, toward the outfield.
              const mx = (X(0) + x2) / 2;
              const my = (Y(0) + y2) / 2;
              const dx = x2 - X(0);
              const dy = y2 - Y(0);
              const len = Math.hypot(dx, dy) || 1;
              const side = dx >= 0 ? -1 : 1;
              const off = len * 0.22;
              const cx = mx + side * (-dy / len) * off;
              const cy = my + side * (dx / len) * off;
              return (
                <G key={p.paId}>
                  <Path d={`M ${X(0)} ${Y(0)} Q ${cx} ${cy} ${x2} ${y2}`} stroke={color} strokeWidth={1.6} fill="none" opacity={0.8} />
                  <Circle cx={x2} cy={y2} r={3} fill={color} />
                </G>
              );
            }
            return (
              <G key={p.paId}>
                <Line
                  x1={X(0)}
                  y1={Y(0)}
                  x2={x2}
                  y2={y2}
                  stroke={color}
                  strokeWidth={1.6}
                  strokeDasharray={p.type === 'line' ? undefined : '4,3'}
                  opacity={0.8}
                />
                <Circle cx={x2} cy={y2} r={3} fill={color} />
              </G>
            );
          })}
        </Svg>
      </View>
      <View style={st.legend}>
        <Text style={st.legendText}>
          <Text style={{ color: HIT, fontWeight: '700' }}>Hit</Text> · <Text style={{ color: OUT, fontWeight: '700' }}>Out</Text> ·
          dashed = bunt / groundball · solid = line drive · arc = fly ball
        </Text>
        <Text style={st.legendText}>
          {shown.length} balls in play · LF {fmtPct(fieldSplit.lf)} · CF {fmtPct(fieldSplit.cf)} · RF {fmtPct(fieldSplit.rf)}
        </Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16, paddingVertical: 6 },
  legend: { paddingHorizontal: 16, paddingTop: 4, gap: 2 },
  legendText: { fontSize: 12, color: Colors.light.textSecondary, textAlign: 'center' },
});
