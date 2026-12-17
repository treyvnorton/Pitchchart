/** Read hooks shared by the team, season, roster and schedule screens. */
import { useMemo } from 'react';

import { isOpponentTeam } from '@/data/repo';
import { useSettings, useTable } from '@/data/store';
import type { Game, Id, Scoreboard, Season, Team } from '@/data/types';
import { computeRecord, type Record as WLRecord, type Score } from '@/features/schedule/logic';

export function useOurTeam(): Team | undefined {
  const teams = useTable('teams');
  const settings = useSettings();
  return useMemo(
    () => teams.find((t) => t.id === settings.ourTeamId) ?? teams.find((t) => t.isOurs),
    [teams, settings.ourTeamId],
  );
}

/** Our seasons, newest first. */
export function useSeasons(): Season[] {
  const seasons = useTable('seasons');
  const us = useOurTeam();
  return useMemo(
    () =>
      seasons
        .filter((s) => !us || s.teamId === us.id)
        .sort((a, b) => (b.startDate ?? b.createdAt).localeCompare(a.startDate ?? a.createdAt)),
    [seasons, us],
  );
}

export function useActiveSeason(): Season | undefined {
  const seasons = useSeasons();
  const { activeSeasonId } = useSettings();
  return seasons.find((s) => s.id === activeSeasonId) ?? seasons.find((s) => s.isActive) ?? seasons[0];
}

export function useOpponents(): Team[] {
  const teams = useTable('teams');
  return useMemo(() => teams.filter(isOpponentTeam).sort((a, b) => a.name.localeCompare(b.name)), [teams]);
}

export function scoreFrom(scoreboards: Record<Id, Scoreboard>, g: Game): Score | undefined {
  const sb = scoreboards[g.id];
  return sb ? { us: sb.ourRuns, them: sb.theirRuns } : undefined;
}

/** A function giving each game's score from the hand-set scoreboard. */
export function useScoreOf(): (g: Game) => Score | undefined {
  const { scoreboards } = useSettings();
  return useMemo(() => (g: Game) => scoreFrom(scoreboards, g), [scoreboards]);
}

/** Record over a set of games. */
export function useRecordFor(games: Game[]): WLRecord {
  const scoreOf = useScoreOf();
  return useMemo(() => computeRecord(games, scoreOf), [games, scoreOf]);
}

/** Map of team id to team, for labels. */
export function useTeamsById(): Map<Id, Team> {
  const teams = useTable('teams');
  return useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
}

/** Season filter value: a season id, or null for all seasons. */
export type SeasonFilter = Id | null;
