/**
 * The stats area of a player page, for our players and opponents alike.
 * Career (all seasons) by default, with a season filter; hitting and pitching
 * tabs when the player has both.
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useAccess } from '@/sync/access';
import { filterPAs, filterPitches, type StatFilters } from '@/stats/filters';

import { FilterBar } from './FilterBar';
import { HitterReports } from './HitterReports';
import { PitcherReports } from './PitcherReports';
import { Empty, Segmented } from './ui';
import { useDerivedStats } from './useStats';

export function PlayerStatsSection({ playerId, teamId }: { playerId: string; teamId: string }) {
  const d = useDerivedStats();
  const [filters, setFilters] = useState<StatFilters>({});

  const allBat = useMemo(() => d.paRows.filter((r) => r.batter.id === playerId), [d, playerId]);
  const allPitchesSeen = useMemo(() => d.pitchRows.filter((r) => r.batter.id === playerId), [d, playerId]);
  const allPitched = useMemo(() => d.pitchRows.filter((r) => r.pitcher.id === playerId), [d, playerId]);
  const allCredited = useMemo(() => d.paRows.filter((r) => r.pitcher.id === playerId), [d, playerId]);

  const hasHitting = allBat.length > 0;
  const hasPitching = allPitched.length > 0;
  const [side, setSide] = useState<'hitting' | 'pitching'>(hasHitting || !hasPitching ? 'hitting' : 'pitching');
  const effectiveSide = side === 'hitting' && !hasHitting && hasPitching ? 'pitching' : side;

  const bat = useMemo(
    () => ({
      pas: filterPAs(allBat, filters, d, 'batting', teamId),
      pitches: filterPitches(allPitchesSeen, filters, d, 'batting', teamId),
    }),
    [allBat, allPitchesSeen, filters, d, teamId],
  );
  const pit = useMemo(
    () => ({
      pas: filterPAs(allCredited, filters, d, 'pitching', teamId),
      pitches: filterPitches(allPitched, filters, d, 'pitching', teamId),
    }),
    [allCredited, allPitched, filters, d, teamId],
  );

  const access = useAccess();
  if (!access.canSeePlayer(playerId)) return <Empty text={`Individual stats are hidden. ${access.hiddenNote}`} />;
  if (!hasHitting && !hasPitching) return <Empty text="No charted pitches for this player yet." />;

  return (
    <View>
      {hasHitting && hasPitching && (
        <Segmented
          value={effectiveSide}
          options={[
            { value: 'hitting', label: 'Hitting' },
            { value: 'pitching', label: 'Pitching' },
          ]}
          onChange={setSide}
        />
      )}
      <FilterBar d={d} filters={filters} onChange={setFilters} teamId={teamId} />
      {effectiveSide === 'hitting' ? (
        <HitterReports pas={bat.pas} pitches={bat.pitches} />
      ) : (
        <PitcherReports d={d} teamId={teamId} pas={pit.pas} pitches={pit.pitches} />
      )}
    </View>
  );
}
