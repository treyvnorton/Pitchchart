import { memo } from 'react';
import { Circle, G, Path, Polygon, Rect } from 'react-native-svg';

import { Paper } from '@/constants/theme';
import type { BattedBallType, FieldPoint } from '@/data/types';
import { battedBallPath, isDashed } from './geometry';

interface Props {
  homeX: number;
  homeY: number;
  /** Outfield arc radius; everything else scales from it. */
  r: number;
  /** Line width scale (1 on the full sheet). */
  stroke?: number;
  bases?: { on1: boolean; on2: boolean; on3: boolean };
}

/** The paper field diagram: foul lines, outfield arc, dashed infield arc, diamond. */
export const FieldDiagram = memo(function FieldDiagram({ homeX, homeY, r, stroke = 1, bases }: Props) {
  const k = r / 55.89;
  const d = 17.85 * k; // diamond half-diagonal
  const fl = r / Math.SQRT2;
  const ir = 41.31 * k;
  const il = ir / Math.SQRT2;
  const baseSize = 2.6 * k;
  const basePts = [
    { x: homeX + d, y: homeY - d, on: bases?.on1 },
    { x: homeX, y: homeY - 2 * d, on: bases?.on2 },
    { x: homeX - d, y: homeY - d, on: bases?.on3 },
  ];
  return (
    <G>
      <Path d={`M ${homeX} ${homeY} L ${homeX - fl} ${homeY - fl}`} stroke={Paper.field} strokeWidth={0.8 * stroke} />
      <Path d={`M ${homeX} ${homeY} L ${homeX + fl} ${homeY - fl}`} stroke={Paper.field} strokeWidth={0.8 * stroke} />
      <Path
        d={`M ${homeX - fl} ${homeY - fl} A ${r} ${r} 0 0 1 ${homeX + fl} ${homeY - fl}`}
        stroke={Paper.field}
        strokeWidth={0.8 * stroke}
        fill="none"
      />
      <Path
        d={`M ${homeX - il} ${homeY - il} A ${ir} ${ir} 0 0 1 ${homeX + il} ${homeY - il}`}
        stroke={Paper.field}
        strokeWidth={0.6 * stroke}
        strokeDasharray={`${2 * k} ${2 * k}`}
        fill="none"
      />
      <Polygon
        points={`${homeX},${homeY} ${homeX + d},${homeY - d} ${homeX},${homeY - 2 * d} ${homeX - d},${homeY - d}`}
        stroke={Paper.faint}
        strokeWidth={0.9 * stroke}
        fill="none"
      />
      {basePts.map((b, i) => (
        <Rect
          key={i}
          x={b.x - baseSize / 2 - (b.on ? baseSize * 0.6 : 0)}
          y={b.y - baseSize / 2 - (b.on ? baseSize * 0.6 : 0)}
          width={baseSize * (b.on ? 2.2 : 1)}
          height={baseSize * (b.on ? 2.2 : 1)}
          transform={`rotate(45 ${b.x} ${b.y})`}
          fill={b.on ? Paper.pen : Paper.faint}
        />
      ))}
      <Polygon
        points={`${homeX - 2.4 * k},${homeY - 2.4 * k} ${homeX + 2.4 * k},${homeY - 2.4 * k} ${homeX + 2.4 * k},${homeY} ${homeX},${homeY + 2.4 * k} ${homeX - 2.4 * k},${homeY}`}
        fill={Paper.faint}
      />
      <Circle cx={homeX} cy={homeY - d} r={1.6 * k} fill="none" stroke={Paper.faint} strokeWidth={0.6 * stroke} />
    </G>
  );
});

/** A charted batted ball: dashed (bunt, ground ball), solid (line drive) or arc (fly ball). */
export function BattedBallLine({
  type,
  end,
  homeX,
  homeY,
  r,
  width,
  color = Paper.pen,
}: {
  type: BattedBallType | undefined;
  end: FieldPoint;
  homeX: number;
  homeY: number;
  r: number;
  width: number;
  color?: string;
}) {
  const dash = isDashed(type) ? `${width * 3} ${width * 2.2}` : undefined;
  const tip = { x: homeX + end.x * r, y: homeY - end.y * r };
  return (
    <G>
      <Path
        d={battedBallPath(type, end, homeX, homeY, r)}
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dash}
        strokeLinecap="round"
        fill="none"
        opacity={type ? 1 : 0.6}
      />
      <Circle cx={tip.x} cy={tip.y} r={width * 1.3} fill={color} />
    </G>
  );
}
