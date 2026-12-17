/**
 * Account & team: sign in, start or join a team, see sync status, and get to
 * the member list and access settings. Reached from Settings.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { confirm, notify } from '@/features/common/confirm';
import { Badge, Button, ButtonRow, Card, Field, ListRow, Screen, SectionHeader, Title, palette } from '@/features/common/ui';
import { useOurTeam } from '@/features/teams/hooks';
import {
  cancelMyRequest,
  canEditRole,
  createTeam,
  leaveTeam,
  parseJoinCode,
  refreshMembership,
  ROLE_LABELS,
  signOut,
  updateMyName,
  useAccount,
} from '@/sync/account';
import { syncEngine } from '@/sync/engine';
import { SignInForm } from './SignInForm';
import { SyncStatusText, useSyncStatus } from './SyncStatusRow';

export function AccountScreen() {
  const account = useAccount();
  const us = useOurTeam();
  const status = useSyncStatus();
  const [teamName, setTeamName] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [myName, setMyName] = useState(account.profile?.name ?? '');

  useEffect(() => {
    if (account.profile) void refreshMembership();
  }, [account.profile?.userId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setMyName(account.profile?.name ?? ''), [account.profile?.name]);

  if (!account.available) {
    return (
      <Screen>
        <Title sub="This copy of the app has no cloud database connected">Account</Title>
        <Card style={{ padding: 16 }}>
          <Text style={{ color: palette.inkSoft }}>
            Everything you chart is saved on this device. Logins and syncing turn on once the team’s cloud database is
            connected (see docs/accounts-and-sync.md).
          </Text>
        </Card>
      </Screen>
    );
  }

  const busyRun = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e: any) {
      notify('Something went wrong', String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  // ---------------------------------------------------------------- signed out
  if (!account.profile) {
    return (
      <Screen>
        <Title sub="Sign in to sync charts across devices and share them with your staff">Account</Title>
        <SignInForm />
        <Text style={{ color: palette.inkSoft, fontSize: 12, marginTop: 10 }}>
          Charting never needs a connection. Pitches save on this device and sync when you have signal.
        </Text>
      </Screen>
    );
  }

  const team = account.team;
  const editor = canEditRole(team?.role);

  const doSignOut = () =>
    confirm(
      'Sign out?',
      (team ? 'The team’s data will be removed from this device. It stays safe in the cloud.' : '') +
        (status.pending ? `\n\n${status.pending} changes have not synced yet and will be lost.` : ''),
      () => void busyRun(signOut),
      { yesLabel: 'Sign out', destructive: true },
    );

  return (
    <Screen>
      <Title sub={account.profile.contact}>Account</Title>

      <SectionHeader title="You" />
      <Card style={{ padding: 16 }}>
        <Field label="Your name" value={myName} onChangeText={setMyName} placeholder="First and last name" />
        <ButtonRow>
          <Button
            small
            kind="secondary"
            label="Save name"
            disabled={busy || !myName.trim() || myName.trim() === account.profile.name}
            onPress={() => void busyRun(() => updateMyName(myName))}
          />
          <Button small kind="ghost" label="Sign out" onPress={doSignOut} />
        </ButtonRow>
      </Card>

      {team ? (
        <>
          <SectionHeader title="Team" />
          <Card>
            <ListRow
              title={team.clubName}
              subtitle={<SyncStatusText />}
              right={<Badge label={ROLE_LABELS[team.role]} tone={editor ? 'accent' : 'neutral'} />}
            />
            <ListRow title="Sync now" onPress={() => void syncEngine.syncNow()} />
            {editor ? (
              <>
                <ListRow title="Staff, players & fans" subtitle="Approve requests, share the team link" onPress={() => router.push('/members')} />
                <ListRow title="What players and fans can see" onPress={() => router.push('/access')} last />
              </>
            ) : (
              <ListRow
                last
                title="View only"
                subtitle={
                  team.role === 'player'
                    ? 'Players can see stats; coaches chart and edit.'
                    : 'Fans can see stats your coaches share; coaches chart and edit.'
                }
              />
            )}
          </Card>
          <ButtonRow>
            <Button
              small
              kind="ghost"
              label="Leave team"
              onPress={() =>
                confirm('Leave team?', 'You’ll need the team link and approval to rejoin. The team’s data will be removed from this device.', () =>
                  void busyRun(leaveTeam),
                  { yesLabel: 'Leave', destructive: true },
                )
              }
            />
          </ButtonRow>
        </>
      ) : (
        <>
          {account.requests.length ? (
            <>
              <SectionHeader title="Your requests" />
              <Card>
                {account.requests.map((r, i) => (
                  <ListRow
                    key={r.clubId}
                    last={i === account.requests.length - 1}
                    title={`Asked to join as ${ROLE_LABELS[r.role].toLowerCase()}`}
                    subtitle={r.status === 'declined' ? 'Declined. Ask the team if this is a mistake.' : 'Waiting for the team to approve'}
                    right={<Button small kind="ghost" label="Cancel" onPress={() => void busyRun(() => cancelMyRequest(r.clubId))} />}
                  />
                ))}
              </Card>
              <ButtonRow>
                <Button small kind="secondary" label="Check again" onPress={() => void busyRun(refreshMembership)} />
              </ButtonRow>
            </>
          ) : null}

          <SectionHeader title="Join a team" />
          <Card style={{ padding: 16 }}>
            <Text style={{ color: palette.inkSoft, marginBottom: 10 }}>
              Teams can’t be searched. Open the team link someone sent you, or paste it here.
            </Text>
            <Field label="Team link" value={link} onChangeText={setLink} placeholder="pitchchart://join/…" autoCapitalize="none" />
            <Button
              label="Continue"
              disabled={!parseJoinCode(link)}
              onPress={() => {
                const code = parseJoinCode(link);
                if (code) router.push(`/join/${code}`);
              }}
            />
          </Card>

          <SectionHeader title="Start a team" />
          <Card style={{ padding: 16 }}>
            <Text style={{ color: palette.inkSoft, marginBottom: 10 }}>
              You’ll be the admin. Everything on this device (roster, schedule, charts) becomes the team’s data, and you can
              invite unlimited staff.
            </Text>
            <Field label="Team name" value={teamName} onChangeText={setTeamName} placeholder={us?.name ?? 'Team name'} />
            <Button
              label={busy ? 'Please wait…' : 'Start team'}
              disabled={busy}
              onPress={() => void busyRun(() => createTeam(teamName.trim() || us?.name || 'Our Team'))}
              testID="start-team"
            />
          </Card>
        </>
      )}
    </Screen>
  );
}
