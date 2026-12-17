/**
 * Derived, render-ready data for one sheet (one batting team's chart).
 */
import { useMemo } from 'react';

import { isStrikeResult } from '@/data/pitchTypes';
import { currentLineup } from '@/data/repo';
import { useDbState, type DbState } from '@/data/store';
import type { Game, Id, LineupSlot, Pitch, PlateAppearance, Player, Team } from '@/data/types';
import { awaitingBallInPlay, countAfter, type Count } from './engine';

export interface SquareView {
  pa?: PlateAppearance;
  pitches: Pitch[];
  count: Count;
  awaitingInPlay: boolean;
  /** Bases occupied when the at-bat began (shaded on the paper). */
  basesAtStart?: { on1: boolean; on2: boolean; on3: boolean };
}

export interface RowView {
  spot: number;
  slot?: LineupSlot;
  player?: Player;
  subbed: boolean;
  /** Earlier occupants of this spot (shown on the SUB lines). */
  previous: Player[];
}

export interface InningLine {
  pitches: number;
  strikes: number;
  balls: number;
}

export interface SheetView {
  game: Game;
  battingTeamId: Id;
  fieldingTeamId: Id;
  battingTeam?: Team;
  fieldingTeam?: Team;
  opponent?: Team;
  rows: RowView[];
  squares: Map<string, SquareView>;
  pitcher?: Player;
  /** Current pitcher's pitches/strikes/balls by inning (key 10 = extra innings). */
  pitcherByInning: Map<number, InningLine>;
  pitcherTotal: InningLine;
  maxColumn: number;
}

export const squareId = (spot: number, column: number) => `${spot}:${column}`;

export const EMPTY_SQUARE: SquareView = {
  pitches: [],
  count: { balls: 0, strikes: 0 },
  awaitingInPlay: false,
};

export function buildSheetView(db: DbState, game: Game, battingTeamId: Id): SheetView {
  const fieldingTeamId = battingTeamId === game.teamId ? game.opponentId : game.teamId;
  const slots = Object.values(db.lineupSlots).filter((s) => s.gameId === game.id && s.teamId === battingTeamId);
  const lineup = currentLineup(slots, game.id, battingTeamId);
  const rows: RowView[] = [];
  for (let spot = 1; spot <= 9; spot++) {
    const slot = lineup.get(spot);
    const prev = slots
      .filter((s) => s.spot === spot && s.order < (slot?.order ?? 0))
      .sort((a, b) => a.order - b.order)
      .map((s) => db.players[s.playerId])
      .filter(Boolean);
    rows.push({ spot, slot, player: slot ? db.players[slot.playerId] : undefined, subbed: (slot?.order ?? 0) > 0, previous: prev });
  }

  const pitchesByPA = new Map<Id, Pitch[]>();
  const allGamePitches: Pitch[] = [];
  for (const p of Object.values(db.pitches)) {
    if (p.gameId !== game.id) continue;
    allGamePitches.push(p);
    if (p.battingTeamId !== battingTeamId) continue;
    const list = pitchesByPA.get(p.plateAppearanceId) ?? [];
    list.push(p);
    pitchesByPA.set(p.plateAppearanceId, list);
  }
  const squares = new Map<string, SquareView>();
  let maxColumn = 0;
  for (const pa of Object.values(db.plateAppearances)) {
    if (pa.gameId !== game.id || pa.battingTeamId !== battingTeamId) continue;
    const pitches = (pitchesByPA.get(pa.id) ?? []).sort((a, b) => a.number - b.number);
    const first = pitches[0]?.situation;
    squares.set(squareId(pa.spot, pa.column), {
      pa,
      pitches,
      count: countAfter(pitches),
      awaitingInPlay: awaitingBallInPlay(pa, pitches),
      basesAtStart: first ? { on1: first.on1, on2: first.on2, on3: first.on3 } : undefined,
    });
    maxColumn = Math.max(maxColumn, pa.column);
  }

  // Current pitcher for the fielding team.
  let appearance;
  for (const a of Object.values(db.pitchingAppearances)) {
    if (a.gameId === game.id && a.teamId === fieldingTeamId && (!appearance || a.order > appearance.order)) {
      appearance = a;
    }
  }
  const pitcher = appearance ? db.players[appearance.pitcherId] : undefined;
  const pitcherByInning = new Map<number, InningLine>();
  const pitcherTotal: InningLine = { pitches: 0, strikes: 0, balls: 0 };
  if (pitcher) {
    for (const p of allGamePitches) {
      if (p.pitcherId !== pitcher.id) continue;
      const inn = Math.min(p.situation.inning, 10);
      const line = pitcherByInning.get(inn) ?? { pitches: 0, strikes: 0, balls: 0 };
      line.pitches++;
      pitcherTotal.pitches++;
      if (isStrikeResult(p.result)) {
        line.strikes++;
        pitcherTotal.strikes++;
      } else {
        line.balls++;
        pitcherTotal.balls++;
      }
      pitcherByInning.set(inn, line);
    }
  }

  return {
    game,
    battingTeamId,
    fieldingTeamId,
    battingTeam: db.teams[battingTeamId],
    fieldingTeam: db.teams[fieldingTeamId],
    opponent: db.teams[game.opponentId],
    rows,
    squares,
    pitcher,
    pitcherByInning,
    pitcherTotal,
    maxColumn,
  };
}

export function useSheetView(game: Game | undefined, battingTeamId: Id | undefined): SheetView | undefined {
  const db = useDbState();
  return useMemo(
    () => (game && battingTeamId ? buildSheetView(db, game, battingTeamId) : undefined),
    [db, game, battingTeamId],
  );
}
