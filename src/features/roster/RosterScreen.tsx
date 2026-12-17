/**
 * Roster for a team and season. Used by the Roster tab (our team) and by the
 * opponent team page. Players are one record across seasons; a season filter
 * narrows the list to that season's roster with that season's numbers.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { useTable } from '@/data/store';
import type { Id, Team } from '@/data/types';
import { Button, ButtonRow, Card, EmptyState, ListRow, SectionHeader, ToggleRow, palette } from '@/features/common/ui';
import { addToSeason } from '@/features/teams/actions';
import { PlayerRow, SeasonPicker } from '@/features/teams/components';
import { useActiveSeason, useSeasons } from '@/features/teams/hooks';
import { rosterRows } from './logic';

export function RosterList({ team, seasonFilter = true }: { team: Team; seasonFilter?: boolean }) {
  const players = useTable('players');
  const entries = useTable('rosterEntries');
  const seasons = useSeasons();
  const active = useActiveSeason();
  const [picked, setPicked] = useState<Id | null | undefined>(undefined);
  const [showInactive, setShowInactive] = useState(false);
  // Opponent rosters are not split by season (one saved roster we reuse).
  const useSeason = seasonFilter && team.isOurs && seasons.length > 0;
  const seasonId = useSeason ? (picked === undefined ? (active?.id ?? null) : picked) : null;

  const rows = useMemo(
    () => rosterRows(players, entries, team.id, seasonId, { includeInactive: showInactive }),
    [players, entries, team.id, seasonId, showInactive],
  );
  const notOnSeason = useMemo(() => {
    if (!seasonId) return [];
    const on = new Set(rows.map((r) => r.player.id));
    return rosterRows(players, entries, team.id, null).filter((r) => !on.has(r.player.id));
  }, [players, entries, team.id, seasonId, rows]);

  const activeCount = rows.filter((r) => r.player.active).length;
  const pitchers = rows.filter((r) => r.player.active && r.player.positions.includes('P')).length;

  return (
    <View>
      {useSeason ? <SeasonPicker seasons={seasons} value={seasonId} onChange={setPicked} /> : null}
      <ButtonRow>
        <Button
          label="+ Add player"
          testID="add-player"
          onPress={() =>
            router.push({
              pathname: '/player/edit',
              params: { teamId: team.id, ...(seasonId ? { seasonId } : {}) },
            })
          }
        />
      </ButtonRow>
      <SectionHeader
        title={`${activeCount} player${activeCount === 1 ? '' : 's'}${pitchers ? ` · ${pitchers} pitcher${pitchers === 1 ? '' : 's'}` : ''}`}
      />
      {rows.length === 0 ? (
        <EmptyState
          title={seasonId ? 'No one on this season’s roster yet' : 'No players yet'}
          body={
            team.isOurs
              ? 'Add players here. Each player keeps one record across every season.'
              : 'Add players by hand. This roster is saved and reused every time you play this team.'
          }
        />
      ) : (
        <Card>
          {rows.map((r, i) => (
            <PlayerRow key={r.player.id} row={r} last={i === rows.length - 1} />
          ))}
        </Card>
      )}
      <ToggleRow label="Show inactive players" value={showInactive} onChange={setShowInactive} />

      {notOnSeason.length ? (
        <>
          <SectionHeader
            title={`Not on this season’s roster (${notOnSeason.length})`}
            right={
              <Button
                label="Add all"
                small
                kind="ghost"
                onPress={() => notOnSeason.forEach((r) => addToSeason(r.player.id, seasonId!, r.number))}
              />
            }
          />
          <Card>
            {notOnSeason.map((r, i) => (
              <ListRow
                key={r.player.id}
                last={i === notOnSeason.length - 1}
                title={`${r.number ? `#${r.number} ` : ''}${r.player.firstName} ${r.player.lastName}`}
                right={
                  <Button label="Add" small kind="secondary" onPress={() => addToSeason(r.player.id, seasonId!, r.number)} />
                }
              />
            ))}
          </Card>
          <Text style={{ color: palette.inkSoft, fontSize: 12, marginTop: 6 }}>
            Returning players keep their record and stats; adding them only puts them on this season’s roster.
          </Text>
        </>
      ) : null}
    </View>
  );
}
