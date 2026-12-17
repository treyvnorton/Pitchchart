/**
 * The full paper pitching chart for one batting team, drawn to match the
 * designed paper sheet, with everything charted so far written on it.
 */
import { memo } from 'react';
import Svg, { G, Line, Rect, Text } from 'react-native-svg';

import { Paper } from '@/constants/theme';
import { PA_RESULT_SHORT } from '@/data/pitchTypes';
import { playerName } from '@/data/repo';
import type { PAResult } from '@/data/types';
import { BattedBallLine, FieldDiagram } from './FieldDiagram';
import {
  COUNT_BOX,
  FIELD_HOME,
  FIELD_R,
  GRID_BOTTOM,
  GRID_RIGHT,
  GRID_X,
  GRID_Y,
  INN_BOX,
  INNING_TABLE,
  RESULT_BOX,
  ROW_H,
  SHEET_H,
  SHEET_W,
  SQUARE_W,
  SQUARE_X0,
  STRIP_CELLS,
  STRIP_CELL_W,
  STRIP_HEAD_H,
  STRIP_ROW_H,
  squareOrigin,
} from './geometry';
import { squareId, type SheetView, type SquareView } from '../sheetView';

const FONT = 'Helvetica';
const INK = Paper.ink;

/** Static parts of the sheet (lines, labels, empty fields). Drawn once. */
const SheetBackground = memo(function SheetBackground({ page }: { page: number }) {
  const els: React.ReactNode[] = [];
  let k = 0;
  const key = () => k++;
  const T = (x: number, y: number, s: string, size: number, weight: any = '700', anchor: any = 'start', fill: string = INK) =>
    els.push(
      <Text key={key()} x={x} y={y} fontSize={size} fontWeight={weight} textAnchor={anchor} fill={fill} fontFamily={FONT}>
        {s}
      </Text>,
    );
  const L = (x1: number, y1: number, x2: number, y2: number, stroke: string, w: number) =>
    els.push(<Line key={key()} x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={w} />);

  // Title and header fields
  els.push(
    <Text key={key()} x={425} y={58} fontSize={20} fontWeight="800" textAnchor="middle" fill={INK} letterSpacing={2} fontFamily={FONT}>
      PITCHING CHART
    </Text>,
  );
  const fields: [string, number, number, number][] = [
    ['PITCHER', 30, 71.4, 221.4],
    ['#', 233.4, 243.6, 273.6],
    ['DATE', 285.6, 311.4, 386.4],
    ['OPPONENT', 398.4, 445, 575],
    ['LOCATION', 587, 633.6, 728.6],
  ];
  for (const [label, lx, x1, x2] of fields) {
    T(lx, 88, label, 7.5);
    L(x1, 90, x2, 90, INK, 0.8);
  }
  T(740.6, 88, 'HOME  /  AWAY', 7.5);

  // Inning table
  const it = INNING_TABLE;
  const tableRight = 708;
  els.push(<Rect key={key()} x={it.x} y={it.y} width={tableRight - it.x} height={it.rowH} fill={Paper.shade} />);
  ['INNING', 'PITCHES', 'STRIKES', 'BALLS'].forEach((s, i) => T(it.x + 6, it.y + 10.5 + i * it.rowH, s, 7));
  for (let i = 0; i <= 4; i++) L(it.x, it.y + i * it.rowH, tableRight, it.y + i * it.rowH, INK, 0.8);
  const colXs = [it.x, it.x + it.labelW];
  for (let c = 1; c <= 10; c++) colXs.push(it.x + it.labelW + c * it.colW);
  colXs.push(tableRight);
  for (const x of colXs) L(x, it.y, x, it.y + 4 * it.rowH, INK, 0.8);
  const heads = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'EX'];
  heads.forEach((h, i) => T(it.x + it.labelW + i * it.colW + it.colW / 2, it.y + 10.5, h, 7, '700', 'middle'));
  T((colXs[11] + tableRight) / 2, it.y + 10.5, 'TOTAL', 7, '700', 'middle');

  // Rows
  for (let spot = 1; spot <= 9; spot++) {
    const y = GRID_Y + (spot - 1) * ROW_H;
    els.push(<Rect key={key()} x={GRID_X} y={y} width={92} height={ROW_H} fill={Paper.rowShade} />);
    T(38, y + 30, String(spot), 22, '800');
    T(60, y + 14, 'NAME', 5.5, '700', 'start', '#666');
    L(60, y + 26, 110, y + 26, Paper.line, 0.6);
    T(60, y + 38, '#', 6.5, '700', 'start', '#666');
    L(66, y + 39, 86, y + 39, Paper.line, 0.6);
    T(90, y + 38, 'L  R  S', 6.5, '700', 'start', '#666');
    T(38, y + 58, 'SUB', 5.5, '700', 'start', '#666');
    L(38, y + 72, 116, y + 72, Paper.line, 0.6);
    L(38, y + 86, 116, y + 86, Paper.line, 0.6);
    T(119, y + 15, 'B', 6, '800', 'end');
    T(119, y + 26.5, 'S', 6, '800', 'end');
    for (let c = 1; c <= 5; c++) {
      const o = squareOrigin(spot, c);
      els.push(<Rect key={key()} x={o.x} y={o.y} width={SQUARE_W} height={STRIP_HEAD_H} fill={Paper.shade} />);
      for (let i = 0; i < STRIP_CELLS; i++) {
        T(o.x + (i + 0.5) * STRIP_CELL_W, o.y + 5.1, String(i + 1), 4.6, '600', 'middle', Paper.line);
      }
      for (let i = 0; i <= STRIP_CELLS; i++) {
        L(o.x + i * STRIP_CELL_W, o.y, o.x + i * STRIP_CELL_W, o.y + STRIP_HEAD_H + 2 * STRIP_ROW_H, Paper.line, 0.5);
      }
      L(o.x, o.y + STRIP_HEAD_H, o.x + SQUARE_W, o.y + STRIP_HEAD_H, Paper.line, 0.5);
      L(o.x, o.y + STRIP_HEAD_H + STRIP_ROW_H, o.x + SQUARE_W, o.y + STRIP_HEAD_H + STRIP_ROW_H, Paper.line, 0.5);
      L(o.x, o.y + STRIP_HEAD_H + 2 * STRIP_ROW_H, o.x + SQUARE_W, o.y + STRIP_HEAD_H + 2 * STRIP_ROW_H, INK, 0.9);
      els.push(<FieldDiagram key={key()} homeX={o.x + FIELD_HOME.x} homeY={o.y + FIELD_HOME.y} r={FIELD_R} />);
      T(o.x + 4, o.y + 39.5, 'INN', 5, '700', 'start', Paper.label);
      els.push(
        <Rect key={key()} x={o.x + INN_BOX.x} y={o.y + INN_BOX.y} width={INN_BOX.w} height={INN_BOX.h} fill="none" stroke={Paper.line} strokeWidth={0.6} />,
      );
      T(o.x + RESULT_BOX.x, o.y + 71.56, 'RESULT', 5, '700', 'start', Paper.label);
      els.push(
        <Rect key={key()} x={o.x + RESULT_BOX.x} y={o.y + RESULT_BOX.y} width={RESULT_BOX.w} height={RESULT_BOX.h} fill="none" stroke={Paper.line} strokeWidth={0.8} />,
      );
      T(o.x + 4, o.y + 71.56, 'COUNT', 5, '700', 'start', Paper.label);
      els.push(
        <Rect key={key()} x={o.x + COUNT_BOX.x} y={o.y + COUNT_BOX.y} width={COUNT_BOX.w} height={COUNT_BOX.h} fill="none" stroke={Paper.line} strokeWidth={0.8} />,
      );
    }
    L(GRID_X, y, GRID_RIGHT, y, INK, 1.2);
  }
  // Column rules and frame
  L(SQUARE_X0, GRID_Y, SQUARE_X0, GRID_BOTTOM, INK, 1.2);
  for (let c = 1; c <= 4; c++) L(SQUARE_X0 + c * SQUARE_W, GRID_Y, SQUARE_X0 + c * SQUARE_W, GRID_BOTTOM, INK, 0.9);
  els.push(<Rect key={key()} x={GRID_X} y={GRID_Y} width={GRID_RIGHT - GRID_X} height={GRID_BOTTOM - GRID_Y} fill="none" stroke={INK} strokeWidth={1.6} />);

  // Legend
  const legend: [string, string][] = [
    ['B / S ROWS', 'Pitch type written in the Ball row or the Strike row: FB · 2S · CT · CB · SL · CH · SP · KN · OT'],
    ['STRIKE MARK', 'C called strike · S swinging strike · F foul · X ball in play · HBP hit by pitch (shaded, Ball row)'],
    ['RESULT BOX', 'K · backwards K (looking) · BB · HBP · 1B · 2B · 3B · HR · E · FC · scoring notation (6-3, F8, L4)'],
    ['COUNT', 'balls–strikes when the at-bat ended.  Runners: shaded bases were occupied when the at-bat began.'],
  ];
  legend.forEach(([a, b], i) => {
    T(30, 1034 + i * 13, a, 6.5, '800');
    T(98, 1034 + i * 13, b, 6.5, '400');
  });
  if (page > 0) T(820, 1090, `PAGE ${page + 1} · AT-BATS ${page * 5 + 1}–${page * 5 + 5}`, 6.5, '700', 'end', Paper.label);
  return <G>{els}</G>;
});

/** A result code in the RESULT box; KL is drawn as a backwards K. */
export function ResultMark({
  result,
  notation,
  cx,
  cy,
  size,
}: {
  result: PAResult;
  notation?: string;
  cx: number;
  cy: number;
  size: number;
}) {
  const color = Paper.pen;
  if (result === 'KL') {
    return (
      <G>
        <G transform={`translate(${cx} ${cy}) scale(-1 1)`}>
          <Text x={notation ? size * 0.9 : 0} y={0} fontSize={size} fontWeight="700" textAnchor="middle" fill={color} fontFamily={FONT}>
            K
          </Text>
        </G>
        {notation ? (
          <Text x={cx + size * 0.4} y={cy} fontSize={size * 0.75} fontWeight="700" fill={color} fontFamily={FONT}>
            {notation}
          </Text>
        ) : null}
      </G>
    );
  }
  const text = notation ? `${PA_RESULT_SHORT[result]} ${notation}` : PA_RESULT_SHORT[result];
  const fs = text.length > 6 ? size * 0.7 : size;
  return (
    <Text x={cx} y={cy} fontSize={fs} fontWeight="700" textAnchor="middle" fill={color} fontFamily={FONT}>
      {text}
    </Text>
  );
}

/** What has been charted in one square. */
const SquareMarks = memo(function SquareMarks({ sq, x, y }: { sq: SquareView; x: number; y: number }) {
  const pa = sq.pa;
  if (!pa) return null;
  const pen = Paper.pen;
  const shown = sq.pitches.slice(0, STRIP_CELLS);
  const overflow = sq.pitches.length - shown.length;
  const hx = x + FIELD_HOME.x;
  const hy = y + FIELD_HOME.y;
  const d = 17.85;
  const b = sq.basesAtStart;
  return (
    <G>
      {shown.map((p, i) => {
        const ball = p.result === 'B' || p.result === 'HB';
        const cx = x + (i + 0.5) * STRIP_CELL_W;
        const top = y + STRIP_HEAD_H + (ball ? 0 : STRIP_ROW_H);
        return (
          <G key={p.id}>
            {p.result === 'HB' ? (
              <Rect x={x + i * STRIP_CELL_W + 0.4} y={top + 0.4} width={STRIP_CELL_W - 0.8} height={STRIP_ROW_H - 0.8} fill={Paper.highlight} />
            ) : null}
            <Text x={cx} y={top + (ball && p.result === 'B' ? 8.3 : 6.6)} fontSize={6} fontWeight="700" textAnchor="middle" fill={pen} fontFamily={FONT}>
              {p.type}
            </Text>
            {p.result !== 'B' ? (
              <Text x={cx} y={top + 10.6} fontSize={3.6} fontWeight="700" textAnchor="middle" fill={pen} fontFamily={FONT}>
                {p.result === 'HB' ? 'HBP' : p.result}
              </Text>
            ) : null}
          </G>
        );
      })}
      {overflow > 0 ? (
        <Text x={x + SQUARE_W - 2} y={y + 36} fontSize={5} fontWeight="700" textAnchor="end" fill={pen} fontFamily={FONT}>
          +{overflow} more
        </Text>
      ) : null}
      {b
        ? ([
            [b.on1, hx + d, hy - d],
            [b.on2, hx, hy - 2 * d],
            [b.on3, hx - d, hy - d],
          ] as const).map(([on, bx, by], i) =>
            on ? <Rect key={i} x={bx - 3} y={by - 3} width={6} height={6} transform={`rotate(45 ${bx} ${by})`} fill={pen} opacity={0.55} /> : null,
          )
        : null}
      {pa.hitLocation ? (
        <BattedBallLine type={pa.battedBallType} end={pa.hitLocation} homeX={hx} homeY={hy} r={FIELD_R} width={1.1} />
      ) : null}
      <Text x={x + INN_BOX.x + INN_BOX.w / 2} y={y + INN_BOX.y + 8} fontSize={7} fontWeight="700" textAnchor="middle" fill={pen} fontFamily={FONT}>
        {pa.inning}
      </Text>
      {pa.result ? (
        <>
          <Text x={x + COUNT_BOX.x + COUNT_BOX.w / 2} y={y + COUNT_BOX.y + 10.5} fontSize={8} fontWeight="700" textAnchor="middle" fill={pen} fontFamily={FONT}>
            {`${pa.endBalls ?? sq.count.balls}-${pa.endStrikes ?? sq.count.strikes}`}
          </Text>
          <ResultMark result={pa.result} notation={pa.notation} cx={x + RESULT_BOX.x + RESULT_BOX.w / 2} cy={y + RESULT_BOX.y + 11} size={9} />
        </>
      ) : (
        <Text x={x + COUNT_BOX.x + COUNT_BOX.w / 2} y={y + COUNT_BOX.y + 10.5} fontSize={8} textAnchor="middle" fill="#999" fontFamily={FONT}>
          {`${sq.count.balls}-${sq.count.strikes}`}
        </Text>
      )}
    </G>
  );
});

function fmtDate(iso: string) {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${Number(m)}/${Number(d)}/${y.slice(2)}` : iso;
}

export interface PaperSheetProps {
  view: SheetView;
  page: number;
  width: number;
  height: number;
  /** Square to outline (the one the charter is on). */
  focus?: { spot: number; column: number };
}

/** Full sheet, scaled to fit width x height. */
export function PaperSheet({ view, page, width, height, focus }: PaperSheetProps) {
  const pen = Paper.pen;
  const it = INNING_TABLE;
  const game = view.game;
  const p = view.pitcher;
  const firstCol = page * 5 + 1;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${SHEET_W} ${SHEET_H}`} preserveAspectRatio="xMidYMid meet">
      <Rect x={0} y={0} width={SHEET_W} height={SHEET_H} fill="#fff" />
      <SheetBackground page={page} />

      {/* Header values */}
      <G>
        <Text x={74} y={87.5} fontSize={9} fontWeight="700" fill={pen} fontFamily={FONT}>
          {playerName(p)}
        </Text>
        <Text x={258} y={87.5} fontSize={9} fontWeight="700" fill={pen} textAnchor="middle" fontFamily={FONT}>
          {p?.number ?? ''}
        </Text>
        <Text x={348} y={87.5} fontSize={9} fontWeight="700" fill={pen} textAnchor="middle" fontFamily={FONT}>
          {fmtDate(game.date)}
        </Text>
        <Text x={447} y={87.5} fontSize={9} fontWeight="700" fill={pen} fontFamily={FONT}>
          {view.opponent?.name ?? ''}
        </Text>
        <Text x={636} y={87.5} fontSize={9} fontWeight="700" fill={pen} fontFamily={FONT}>
          {game.location ?? ''}
        </Text>
        {/* circle HOME or AWAY */}
        <Rect
          x={game.homeAway === 'home' ? 738 : 772}
          y={79}
          width={game.homeAway === 'home' ? 26 : 26}
          height={12}
          rx={6}
          fill="none"
          stroke={pen}
          strokeWidth={1}
        />
      </G>
      {Array.from({ length: 10 }, (_, i) => i + 1).map((inn) => {
        const line = view.pitcherByInning.get(inn);
        if (!line) return null;
        const cx = it.x + it.labelW + (inn - 1) * it.colW + it.colW / 2;
        return (
          <G key={inn}>
            {[line.pitches, line.strikes, line.balls].map((v, r) => (
              <Text key={r} x={cx} y={it.y + 10.5 + (r + 1) * it.rowH} fontSize={8} fontWeight="700" textAnchor="middle" fill={pen} fontFamily={FONT}>
                {v}
              </Text>
            ))}
          </G>
        );
      })}
      {view.pitcherTotal.pitches > 0
        ? [view.pitcherTotal.pitches, view.pitcherTotal.strikes, view.pitcherTotal.balls].map((v, r) => (
            <Text key={r} x={680} y={it.y + 10.5 + (r + 1) * it.rowH} fontSize={8} fontWeight="700" textAnchor="middle" fill={pen} fontFamily={FONT}>
              {v}
            </Text>
          ))
        : null}

      {/* Row names */}
      {view.rows.map((row) => {
        const y = GRID_Y + (row.spot - 1) * ROW_H;
        const pl = row.player;
        return (
          <G key={row.spot}>
            <Text x={61} y={y + 24.5} fontSize={pl && playerName(pl).length > 12 ? 6.5 : 8} fontWeight="700" fill={pen} fontFamily={FONT}>
              {playerName(pl)}
            </Text>
            <Text x={76} y={y + 37.5} fontSize={8} fontWeight="700" textAnchor="middle" fill={pen} fontFamily={FONT}>
              {pl?.number ?? ''}
            </Text>
            {pl?.bats ? (
              <Rect x={88.3 + { L: 0, R: 1, S: 2 }[pl.bats] * 7.2} y={y + 31.5} width={7.5} height={8.5} rx={3.5} fill="none" stroke={pen} strokeWidth={0.9} />
            ) : null}
            {row.subbed ? (
              <>
                <Rect x={36} y={y + 52} width={16} height={8} rx={3} fill="none" stroke={pen} strokeWidth={0.9} />
                {row.previous.slice(-2).map((pp, i) => (
                  <Text key={pp.id} x={40} y={y + 70 + i * 14} fontSize={6.5} fill={Paper.label} fontFamily={FONT} textDecoration="line-through">
                    {`${playerName(pp)}${pp.number ? ` #${pp.number}` : ''}`}
                  </Text>
                ))}
              </>
            ) : null}
          </G>
        );
      })}

      {/* Squares */}
      {page > 0 ? (
        <G>
          {Array.from({ length: 9 }, (_, s) =>
            Array.from({ length: 5 }, (_, c) => {
              const o = squareOrigin(s + 1, c + 1);
              return (
                <Text key={`${s}-${c}`} x={o.x + SQUARE_W - 3} y={o.y + 40} fontSize={5} fill={Paper.label} textAnchor="end" fontFamily={FONT}>
                  {`AB ${firstCol + c}`}
                </Text>
              );
            }),
          )}
        </G>
      ) : null}
      {Array.from({ length: 9 }, (_, s) =>
        Array.from({ length: 5 }, (_, c) => {
          const sq = view.squares.get(squareId(s + 1, firstCol + c));
          if (!sq) return null;
          const o = squareOrigin(s + 1, c + 1);
          return <SquareMarks key={`${s}-${c}`} sq={sq} x={o.x} y={o.y} />;
        }),
      )}
      {focus && focus.column >= firstCol && focus.column < firstCol + 5 ? (
        <Rect
          x={squareOrigin(focus.spot, focus.column - firstCol + 1).x + 1}
          y={squareOrigin(focus.spot, focus.column - firstCol + 1).y + 1}
          width={SQUARE_W - 2}
          height={ROW_H - 2}
          fill="none"
          stroke={Paper.pen}
          strokeWidth={2}
          strokeDasharray="5 3"
        />
      ) : null}
    </Svg>
  );
}
