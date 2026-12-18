/** Bullpen sessions in a list (Games tab, newest first, live ones on top). */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { playerName } from '@/data/repo';
import { useTable } from '@/data/store';
import type { Id } from '@/data/types';
import { Badge, Card, ListRow, SectionHeader } from '@/features/common/ui';
import { DateBlock } from '@/features/teams/components';
import { bullpenTrend, fmtPct } from '@/stats/bullpen';

export function BullpenList({ seasonId, pitcherId, max = 15 }: { seasonId?: Id | null; pitcherId?: Id; max?: number }) {
  const bullpens = useTable('bullpens');
  const pitches = useTable('bullpenPitches');
  const players = useTable('players');
  const rows = useMemo(() => {
    const shown = bullpens.filter(
      (b) => (!seasonId || b.seasonId === seasonId) && (!pitcherId || b.pitcherId === pitcherId),
    );
    return bullpenTrend(shown, pitches)
      .reverse()
      .sort((a, b) => Number(b.bullpen.status === 'in_progress') - Number(a.bullpen.status === 'in_progress'))
      .slice(0, max);
  }, [bullpens, pitches, seasonId, pitcherId, max]);
  if (!rows.length) return null;
  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <View>
      <SectionHeader title={`Bullpens (${rows.length})`} />
      <Card>
        {rows.map(({ bullpen: b, summary }, i) => (
          <ListRow
            key={b.id}
            testID={`bullpen-row-${b.id}`}
            last={i === rows.length - 1}
            left={<DateBlock date={b.date} />}
            title={pitcherId ? 'Bullpen' : `Bullpen · ${playerName(byId.get(b.pitcherId)) || 'Pitcher'}`}
            subtitle={`${summary.pitches} pitches · ${fmtPct(summary.strikePct)} strikes`}
            right={b.status === 'in_progress' ? <Badge label="LIVE" tone="live" /> : undefined}
            onPress={() => router.push(`/bullpen/${b.id}`)}
          />
        ))}
      </Card>
    </View>
  );
}
