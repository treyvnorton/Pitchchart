import { EmptyState, Screen, Title } from '@/features/common/ui';
import { RosterList } from '@/features/roster/RosterScreen';
import { useOurTeam } from '@/features/teams/hooks';

/** Roster tab: our players, filtered by season. */
export default function RosterTab() {
  const us = useOurTeam();
  return (
    <Screen>
      <Title sub="Players keep one record across seasons">{us?.name ?? 'Roster'}</Title>
      {us ? <RosterList team={us} /> : <EmptyState title="Loading team…" />}
    </Screen>
  );
}
