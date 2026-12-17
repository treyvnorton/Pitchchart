/**
 * Geometry of the paper pitching chart (viewBox 0 0 850 1100), taken from
 * the designed sheet so the app looks like the paper version.
 */
import type { BattedBallType, FieldPoint } from '@/data/types';

export const SHEET_W = 850;
export const SHEET_H = 1100;

export const GRID_X = 30;
export const GRID_Y = 176;
export const GRID_RIGHT = 820;
export const LABEL_W = 92; // row label column (number, name, #, L R S, SUB)
export const SQUARE_X0 = GRID_X + LABEL_W; // 122
export const SQUARE_W = 139.6;
export const ROW_H = 93.56;
export const GRID_BOTTOM = GRID_Y + ROW_H * 9; // ~1018

// Inside a square (relative to its top-left corner)
export const STRIP_HEAD_H = 6.5;
export const STRIP_ROW_H = 11.5;
export const STRIP_CELLS = 10;
export const STRIP_CELL_W = SQUARE_W / STRIP_CELLS; // 13.96
export const STRIP_BOTTOM = STRIP_HEAD_H + 2 * STRIP_ROW_H; // 29.5
export const INN_BOX = { x: 16, y: 32.5, w: 16, h: 10 };
export const COUNT_BOX = { x: 4, y: 74.56, w: 26, h: 15 };
export const RESULT_BOX = { x: 93.6, y: 74.56, w: 42, h: 15 };
export const FIELD_HOME = { x: SQUARE_W / 2, y: 87.56 };
/** Outfield arc radius (also the foul line length) in sheet units. */
export const FIELD_R = 55.89;
export const INFIELD_ARC_R = 41.31;
export const BASE_DIST = 25.24; // home to first base

// Header
export const INNING_TABLE = { x: 142, y: 102, labelW: 70, colW: 44, totalW: 56, rowH: 15 };

export function squareOrigin(spot: number, columnOnPage: number) {
  return { x: SQUARE_X0 + (columnOnPage - 1) * SQUARE_W, y: GRID_Y + (spot - 1) * ROW_H };
}

/** Hit-test a point in sheet units. Returns spot 1..9 and column 1..5 on the page. */
export function squareAt(x: number, y: number): { spot: number; columnOnPage: number } | undefined {
  if (x < SQUARE_X0 || x > GRID_RIGHT || y < GRID_Y || y > GRID_BOTTOM) return undefined;
  const columnOnPage = Math.min(5, Math.floor((x - SQUARE_X0) / SQUARE_W) + 1);
  const spot = Math.min(9, Math.floor((y - GRID_Y) / ROW_H) + 1);
  return { spot, columnOnPage };
}

/** Hit-test the row label area (name / # / SUB). Returns the spot. */
export function labelAt(x: number, y: number): number | undefined {
  if (x < GRID_X || x >= SQUARE_X0 || y < GRID_Y || y > GRID_BOTTOM) return undefined;
  return Math.min(9, Math.floor((y - GRID_Y) / ROW_H) + 1);
}

// ---------------------------------------------------------------------------
// Batted ball lines, in "field units" (home at 0,0, fence radius 1, y up)
// ---------------------------------------------------------------------------

/** Convert a field point to screen coordinates for a field drawn at (homeX, homeY) with radius r. */
export function toScreen(p: FieldPoint, homeX: number, homeY: number, r: number) {
  return { x: homeX + p.x * r, y: homeY - p.y * r };
}

export function toField(x: number, y: number, homeX: number, homeY: number, r: number): FieldPoint {
  return { x: (x - homeX) / r, y: (homeY - y) / r };
}

/** Keep a drawn end point on the field (fair or foul, but not behind home). */
export function clampFieldPoint(p: FieldPoint): FieldPoint {
  const y = Math.max(p.y, 0.02);
  const len = Math.hypot(p.x, y);
  const max = 1.25;
  return len > max ? { x: (p.x / len) * max, y: (y / len) * max } : { x: p.x, y };
}

/**
 * SVG path for a batted ball: straight for bunt/ground/line, an arc for a fly
 * ball. Dashes are applied by the caller (bunt and ground balls are dashed).
 */
export function battedBallPath(
  type: BattedBallType | undefined,
  end: FieldPoint,
  homeX: number,
  homeY: number,
  r: number,
): string {
  const a = { x: homeX, y: homeY };
  const b = toScreen(end, homeX, homeY, r);
  if (type !== 'fly') return `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // Bow the arc to the left of the ball's path, a third of its length.
  const k = 0.33 * len;
  const cx = mx + (dy / len) * k;
  const cy = my - (dx / len) * k;
  return `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`;
}

export function isDashed(type: BattedBallType | undefined) {
  return type === 'bunt' || type === 'ground';
}
