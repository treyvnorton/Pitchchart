/**
 * Settings tab: our team, seasons, the pitch type list, and data counts.
 * (Backup and CSV export are listed in the spec and come later.)
 */
import { router } from 'expo-router';
import { Switch, Text } from 'react-native';

import { updateSettings, useSettings, useTable } from '@/data/store';
import { Badge, Button, Card, ListRow, Screen, SectionHeader, Title, palette } from '@/features/common/ui';
import { SyncStatusText } from '@/features/account/SyncStatusRow';
import { isPlaceholder } from '@/features/roster/logic';
import { canEditRole, ROLE_LABELS, useAccount } from '@/sync/account';
import { DEFAULT_INNINGS } from './actions';
import { useActiveSeason, useOpponents, useOurTeam, useSeasons } from './hooks';

export function SettingsScreen() {
  const us = useOurTeam();
  const seasons = useSeasons();
  const active = useActiveSeason();
  const settings = useSettings();
  const opponents = useOpponents();
  const players = useTable('players');
  const games = useTable('games');
  const pitches = useTable('pitches');
  const account = useAccount();
  const editor = canEditRole(account.team?.role);

  const ourPlayers = players.filter((p) => p.teamId === us?.id && !isPlaceholder(p)).length;

  return (
    <Screen>
      <Title>Settings</Title>

      <SectionHeader title="Account & sync" />
      <Card>
        {!account.available ? (
          <ListRow last title="This device only" subtitle="No cloud database connected. Everything is saved on this device." />
        ) : !account.profile ? (
          <ListRow last title="Sign in" subtitle="Sync charts across devices and add your staff" onPress={() => router.push('/account')} testID="open-account" />
        ) : account.team ? (
          <>
            <ListRow
              title={account.team.clubName}
              subtitle={<SyncStatusText />}
              right={<Badge label={ROLE_LABELS[account.team.role]} tone={editor ? 'accent' : 'neutral'} />}
              onPress={() => router.push('/account')}
            />
            {editor ? (
              <ListRow last title="Staff, players & fans" subtitle="Unlimited staff · approve requests" onPress={() => router.push('/members')} />
            ) : (
              <ListRow last title={account.profile.name || account.profile.contact} subtitle={account.profile.contact} onPress={() => router.push('/account')} />
            )}
          </>
        ) : (
          <ListRow
            last
            title={account.profile.name || account.profile.contact}
            subtitle={account.requests.some((r) => r.status === 'pending') ? 'Waiting for approval to join a team' : 'Start a team or join one with its link'}
            onPress={() => router.push('/account')}
          />
        )}
      </Card>

      <SectionHeader title="Team" />
      <Card>
        <ListRow
          title={us?.name ?? 'Our Team'}
          subtitle={`Short name ${us?.shortName ?? '—'} · ${ourPlayers} players`}
          onPress={us ? () => router.push(`/team/${us.id}`) : undefined}
        />
        <ListRow
          last
          title="Edit team name"
          onPress={us ? () => router.push({ pathname: '/team/edit', params: { id: us.id } }) : undefined}
        />
      </Card>

      <SectionHeader
        title="Seasons"
        right={<Button label="+ New season" small kind="ghost" testID="new-season" onPress={() => router.push('/season/edit')} />}
      />
      <Card>
        {seasons.length ? (
          seasons.map((s, i) => (
            <ListRow
              key={s.id}
              last={i === seasons.length - 1}
              title={s.name}
              subtitle={`${s.inningsPerGame ?? DEFAULT_INNINGS} innings per game · ${games.filter((g) => g.seasonId === s.id).length} games`}
              right={s.id === active?.id ? <Badge label="Active" tone="accent" /> : null}
              onPress={() => router.push(`/season/${s.id}`)}
            />
          ))
        ) : (
          <ListRow last title="No seasons yet" subtitle="Add one, e.g. Spring 2027, to organize games and rosters" />
        )}
      </Card>
      <Text style={{ color: palette.inkSoft, fontSize: 12, marginTop: 6 }}>
        Starting a new season copies the roster forward. Players keep one record, so stats roll across seasons.
      </Text>

      <SectionHeader title="Pitch types" />
      <Card>
        {settings.pitchTypes.map((pt, i) => (
          <ListRow
            key={pt.code}
            last={i === settings.pitchTypes.length - 1}
            title={`${pt.code} · ${pt.name}`}
            right={
              <Switch
                value={pt.active}
                disabled={!editor}
                onValueChange={(v) =>
                  updateSettings({
                    pitchTypes: settings.pitchTypes.map((x) => (x.code === pt.code ? { ...x, active: v } : x)),
                  })
                }
              />
            }
          />
        ))}
      </Card>
      <Text style={{ color: palette.inkSoft, fontSize: 12, marginTop: 6 }}>
        Turned-off types are hidden from the pitch pop-up. Pitches already charted keep their type.
      </Text>

      <SectionHeader title="Data on this device" />
      <Card>
        <ListRow title="Opponents" right={<Text>{opponents.length}</Text>} />
        <ListRow title="Games" right={<Text>{games.length}</Text>} />
        <ListRow last title="Pitches charted" right={<Text>{pitches.length}</Text>} />
      </Card>
    </Screen>
  );
}
