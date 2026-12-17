/**
 * Landing page for a team link (pitchchart://join/<code>). Sign in if needed,
 * then ask to join as a player, staff or fan. A player picks which player on
 * the roster they are; each player can belong to one login only.
 */
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { useTable } from '@/data/store';
import { notify } from '@/features/common/confirm';
import { Button, Card, ListRow, Screen, SectionHeader, Segmented, Title, palette } from '@/features/common/ui';
import {
  cancelMyRequest,
  getJoinInfo,
  requestToJoin,
  ROLE_LABELS,
  useAccount,
  type JoinInfo,
  type Role,
} from '@/sync/account';
import { SignInForm } from './SignInForm';

type AskRole = Exclude<Role, 'admin'>;

export function JoinScreen({ code }: { code: string }) {
  const account = useAccount();
  const games = useTable('games');
  const [info, setInfo] = useState<JoinInfo | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [role, setRole] = useState<AskRole>('player');
  const [playerId, setPlayerId] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(undefined);
    try {
      setInfo(await getJoinInfo(code));
    } catch (e: any) {
      setError(String(e?.message ?? e));
    }
  }, [code]);

  useEffect(() => {
    if (account.profile) void load();
  }, [account.profile, load]);

  if (!account.available) {
    return (
      <Screen>
        <Title>Join a team</Title>
        <Text>This copy of the app has no cloud database connected, so it can’t join teams.</Text>
      </Screen>
    );
  }

  if (!account.profile) {
    return (
      <Screen>
        <Title sub="Create a login (or sign in), then ask to join">Join a team</Title>
        <SignInForm />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen>
        <Title>Join a team</Title>
        <Card style={{ padding: 16 }}>
          <Text style={{ color: palette.loss }}>{error}</Text>
        </Card>
        <Button kind="secondary" label="Try again" onPress={() => void load()} />
      </Screen>
    );
  }

  if (!info) {
    return (
      <Screen>
        <ActivityIndicator style={{ marginTop: 40 }} />
      </Screen>
    );
  }

  if (info.myRole) {
    return (
      <Screen>
        <Title sub={`You’re on this team as ${ROLE_LABELS[info.myRole].toLowerCase()}`}>{info.clubName}</Title>
        <Button label="Done" onPress={() => router.replace('/account')} />
      </Screen>
    );
  }

  const onAnotherTeam = account.team && account.team.clubId !== info.clubId;
  const deviceHasData = !account.team && games.some((g) => !g.id.startsWith('sample-'));

  const submit = async () => {
    setBusy(true);
    try {
      await requestToJoin(code, role, role === 'player' ? playerId : undefined);
      await load();
    } catch (e: any) {
      notify('Couldn’t send your request', String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  if (info.myRequestRole && info.myRequestStatus) {
    return (
      <Screen>
        <Title sub={`You asked to join as ${ROLE_LABELS[info.myRequestRole].toLowerCase()}`}>{info.clubName}</Title>
        <Card style={{ padding: 16 }}>
          <Text style={{ color: info.myRequestStatus === 'declined' ? palette.loss : palette.inkSoft }}>
            {info.myRequestStatus === 'declined'
              ? 'Your request was declined. Ask the team if this is a mistake, or send a new request below.'
              : 'Waiting for the team to approve. The app links you as soon as they do.'}
          </Text>
        </Card>
        <Button kind="ghost" label="Cancel request" onPress={() => void cancelMyRequest(info.clubId).then(load)} />
        {info.myRequestStatus === 'declined' ? renderRequestForm() : null}
      </Screen>
    );
  }

  return (
    <Screen>
      <Title sub="Ask to join this team">{info.clubName}</Title>
      {onAnotherTeam ? (
        <Text style={{ color: palette.loss, marginBottom: 10 }}>
          You’re already on {account.team!.clubName}. The app follows one team at a time; joining this one switches to it once
          approved.
        </Text>
      ) : null}
      {deviceHasData ? (
        <Text style={{ color: palette.live, marginBottom: 10 }}>
          This device has games charted without an account. Once you’re approved, they’re replaced by the team’s data. If these
          charts are the team’s, start the team from this device instead (Settings → Account).
        </Text>
      ) : null}
      {renderRequestForm()}
    </Screen>
  );

  function renderRequestForm() {
    const players = info!.players;
    return (
      <>
        <Segmented
          label="I am"
          value={role}
          options={[
            { value: 'player', label: 'A player' },
            { value: 'staff', label: 'Staff' },
            { value: 'fan', label: 'A fan' },
          ]}
          onChange={setRole}
        />
        {role === 'player' ? (
          <>
            <SectionHeader title="Which player are you?" />
            <Card>
              {players.length ? (
                players.map((p, i) => (
                  <ListRow
                    key={p.id}
                    last={i === players.length - 1}
                    title={`${p.number ? `#${p.number} ` : ''}${[p.firstName, p.lastName].filter(Boolean).join(' ')}`}
                    subtitle={p.taken ? 'Already has a profile' : undefined}
                    right={playerId === p.id ? <Text style={{ color: palette.accent, fontWeight: '700' }}>✓</Text> : null}
                    onPress={p.taken ? undefined : () => setPlayerId(p.id)}
                  />
                ))
              ) : (
                <ListRow last title="No players on the roster yet" subtitle="Ask a coach to add you first" />
              )}
            </Card>
          </>
        ) : (
          <Text style={{ color: palette.inkSoft, marginBottom: 12 }}>
            {role === 'staff'
              ? 'An admin approves staff. Staff can chart games and see everything.'
              : 'A coach approves fans. Fans see what the team chooses to share.'}
          </Text>
        )}
        <View style={{ height: 12 }} />
        <Button
          label={busy ? 'Sending…' : 'Send request'}
          disabled={busy || (role === 'player' && !playerId)}
          onPress={() => void submit()}
        />
      </>
    );
  }
}
