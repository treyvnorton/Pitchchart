import { useMemo, useState } from 'react';

import { useSettings, useTable } from '@/data/store';
import { derive, type DerivedData } from '@/stats/derive';
import type { StatFilters } from '@/stats/filters';

/** Derived stats data for the whole store, rebuilt only when a table changes. */
export function useDerivedStats(): DerivedData {
  const teams = useTable('teams');
  const seasons = useTable('seasons');
  const players = useTable('players');
  const games = useTable('games');
  const plateAppearances = useTable('plateAppearances');
  const pitches = useTable('pitches');
  return useMemo(
    () => derive({ teams, seasons, players, games, plateAppearances, pitches }),
    [teams, seasons, players, games, plateAppearances, pitches],
  );
}

/** Final score as the charter left it on the corner scoreboard (catches walk-off runs). */
export function useFinalScore(gameId: string | undefined) {
  const settings = useSettings();
  const sb = gameId ? settings.scoreboards[gameId] : undefined;
  return sb ? { ourRuns: sb.ourRuns, theirRuns: sb.theirRuns } : undefined;
}

/** Filter state shared by a report screen. Defaults to all seasons (career). */
export function useStatFilters(initial: StatFilters = {}) {
  const [filters, setFilters] = useState<StatFilters>(initial);
  return { filters, setFilters };
}
