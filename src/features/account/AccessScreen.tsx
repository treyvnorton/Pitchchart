/**
 * What players and fans can see, set separately. Team totals are always
 * visible to everyone on the team.
 */
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { notify } from '@/features/common/confirm';
import { Button, Card, Screen, SectionHeader, Segmented, Title, ToggleRow, palette } from '@/features/common/ui';
import {
  canEditRole,
  DEFAULT_ACCESS,
  saveAccess,
  useAccount,
  type AudienceAccess,
  type IndividualAccess,
  type TeamAccess,
} from '@/sync/account';

export function AccessScreen() {
  const { team } = useAccount();
  const [access, setAccess] = useState<TeamAccess>(team?.access ?? DEFAULT_ACCESS);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (team?.access) setAccess(team.access);
  }, [team?.access]);

  if (!team || !canEditRole(team.role)) return null;
  const dirty = JSON.stringify(access) !== JSON.stringify(team.access);

  const section = (who: 'players' | 'fans') => {
    const a = access[who];
    const set = (patch: Partial<AudienceAccess>) => setAccess({ ...access, [who]: { ...a, ...patch } });
    const options: { value: IndividualAccess; label: string }[] =
      who === 'players'
        ? [
            { value: 'none', label: 'None' },
            { value: 'self', label: 'Only their own' },
            { value: 'all', label: 'All teammates' },
          ]
        : [
            { value: 'none', label: 'None' },
            { value: 'all', label: 'All players' },
          ];
    return (
      <>
        <SectionHeader title={who === 'players' ? 'Players' : 'Fans'} />
        <Card style={{ padding: 14 }}>
          <Segmented
            label="Individual player stats"
            value={who === 'fans' && a.individual === 'self' ? 'none' : a.individual}
            options={options}
            onChange={(v) => set({ individual: v })}
          />
          <ToggleRow label="Opponent stats and scouting reports" value={a.scouting} onChange={(v) => set({ scouting: v })} />
          <ToggleRow label="Follow games live on the chart" value={a.live} onChange={(v) => set({ live: v })} hint="Read-only" />
        </Card>
      </>
    );
  };

  return (
    <Screen>
      <Title sub="Team totals are always visible to everyone on the team">What players and fans see</Title>
      {section('players')}
      {section('fans')}
      <Text style={{ color: palette.inkSoft, fontSize: 12, marginVertical: 8 }}>
        Players and fans can never chart or change anything. These settings decide which screens show them stats.
      </Text>
      <Button
        label={busy ? 'Saving…' : 'Save'}
        disabled={busy || !dirty}
        onPress={async () => {
          setBusy(true);
          try {
            await saveAccess(access);
          } catch (e: any) {
            notify('Couldn’t save', String(e?.message ?? e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </Screen>
  );
}
