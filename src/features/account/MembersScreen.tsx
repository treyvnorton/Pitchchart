/**
 * Everyone on the team: join requests to approve, staff (unlimited, with an
 * "+ Add staff" button always under the last one), players and fans. Adding
 * anyone means sharing the private team link; they ask to join from it and a
 * coach approves. Admins approve staff; admins and staff approve players and fans.
 */
import { useCallback, useEffect, useState } from 'react';
import { Platform, RefreshControl, ScrollView, Share, Text, View } from 'react-native';

import { useTable } from '@/data/store';
import { playerName } from '@/data/repo';
import { confirm, notify } from '@/features/common/confirm';
import { Badge, Button, ButtonRow, Card, ListRow, SectionHeader, Title, palette, styles as ui } from '@/features/common/ui';
import {
  approveRequest,
  declineRequest,
  loadMembers,
  refreshMembership,
  removeMember,
  resetTeamLink,
  ROLE_LABELS,
  setMemberRole,
  teamLinkFor,
  useAccount,
  type JoinRequest,
  type Member,
  type Role,
} from '@/sync/account';

export function MembersScreen() {
  const account = useAccount();
  const team = account.team;
  const players = useTable('players');
  const [members, setMembers] = useState<Member[]>([]);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [open, setOpen] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const isAdmin = team?.role === 'admin';

  const load = useCallback(async () => {
    if (!team) return;
    setLoading(true);
    try {
      const r = await loadMembers(team.clubId);
      setMembers(r.members);
      setRequests(r.requests);
      setError(undefined);
    } catch (e: any) {
      setError(/network|fetch/i.test(String(e?.message)) ? 'No connection. The member list needs signal.' : String(e?.message ?? e));
    } finally {
      setLoading(false);
    }
  }, [team]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!team) return null;

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e: any) {
      notify('Couldn’t do that', String(e?.message ?? e));
    }
    setOpen(undefined);
    await load();
    await refreshMembership();
  };

  const link = team.joinCode ? teamLinkFor(team.joinCode) : '';
  const share = async (who: string) => {
    if (!link) return;
    const message = `Join ${team.clubName} on Pitch Chart${who ? ` as ${who}` : ''}: ${link}\n\nInstall the app, create a login, then open this link to ask to join.`;
    try {
      if (Platform.OS === 'web' && !(globalThis as any).navigator?.share) throw new Error('no share');
      await Share.share({ message });
    } catch {
      notify('Team link', `Send this link to them:\n\n${link}`);
    }
  };

  const canManage = (role: Role) => (role === 'admin' || role === 'staff' ? isAdmin : true);
  const playerLabel = (id?: string) => {
    const p = players.find((x) => x.id === id);
    return p ? `${p.number ? `#${p.number} ` : ''}${playerName(p)}` : 'Unknown player';
  };

  const staff = members.filter((m) => m.role === 'admin' || m.role === 'staff');
  const playerMembers = members.filter((m) => m.role === 'player');
  const fans = members.filter((m) => m.role === 'fan');
  const pending = requests.filter((r) => r.status === 'pending');

  const memberRow = (m: Member, i: number, list: Member[]) => {
    const me = m.userId === team.userId;
    const expanded = open === m.userId;
    const manage = canManage(m.role) && !me;
    return (
      <View key={m.userId}>
        <ListRow
          last={i === list.length - 1 && !expanded}
          title={`${m.name || 'No name'}${me ? ' (you)' : ''}`}
          subtitle={[m.role === 'player' ? playerLabel(m.playerId) : '', m.contact].filter(Boolean).join(' · ')}
          right={<Badge label={ROLE_LABELS[m.role]} tone={m.role === 'admin' ? 'accent' : 'neutral'} />}
          onPress={manage ? () => setOpen(expanded ? undefined : m.userId) : undefined}
        />
        {expanded ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12, paddingTop: 0 }}>
            {isAdmin && m.role === 'staff' ? (
              <Button small kind="secondary" label="Make admin" onPress={() => void act(() => setMemberRole(team.clubId, m.userId, 'admin'))} />
            ) : null}
            {isAdmin && m.role === 'admin' ? (
              <Button small kind="secondary" label="Make staff" onPress={() => void act(() => setMemberRole(team.clubId, m.userId, 'staff'))} />
            ) : null}
            <Button
              small
              kind="danger"
              label="Remove"
              onPress={() =>
                confirm(`Remove ${m.name || 'this person'}?`, 'They lose access to the team. The team’s data stays.', () =>
                  void act(() => removeMember(team.clubId, m.userId)),
                  { yesLabel: 'Remove', destructive: true },
                )
              }
            />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={ui.screenBg}
      contentContainerStyle={ui.screenContent}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
      <Title sub="Anyone with the team link can ask to join. Nobody gets in without approval.">{team.clubName}</Title>
      {error ? <Text style={{ color: palette.loss, marginBottom: 8 }}>{error}</Text> : null}

      <SectionHeader title="Team link" />
      <Card style={{ padding: 14 }}>
        <Text selectable style={{ fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 13 }}>
          {link || 'Load the member list with signal to see the link.'}
        </Text>
        <ButtonRow>
          <Button small label="Share link" disabled={!link} onPress={() => void share('')} />
          {isAdmin ? (
            <Button
              small
              kind="ghost"
              label="Reset link"
              onPress={() =>
                confirm('Reset the team link?', 'The old link stops working. People already on the team are not affected.', () =>
                  void act(resetTeamLink),
                )
              }
            />
          ) : null}
        </ButtonRow>
      </Card>

      {pending.length ? (
        <>
          <SectionHeader title={`Requests (${pending.length})`} />
          <Card>
            {pending.map((r, i) => (
              <View key={r.id} style={i < pending.length - 1 ? { borderBottomWidth: 1, borderColor: palette.line } : undefined}>
                <ListRow
                  last
                  title={r.name || 'No name'}
                  subtitle={`${r.role === 'player' ? `Says they are ${playerLabel(r.playerId)}` : `Wants to join as ${ROLE_LABELS[r.role].toLowerCase()}`} · ${r.contact}`}
                  right={<Badge label={ROLE_LABELS[r.role]} tone="live" />}
                />
                {canManage(r.role) ? (
                  <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 12 }}>
                    <Button small label="Approve" testID={`approve-${r.name}`} onPress={() => void act(() => approveRequest(r.id))} />
                    <Button small kind="secondary" label="Decline" onPress={() => void act(() => declineRequest(r.id))} />
                  </View>
                ) : (
                  <Text style={{ color: palette.inkSoft, fontSize: 12, paddingHorizontal: 12, paddingBottom: 12 }}>
                    An admin approves staff.
                  </Text>
                )}
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title={`Staff (${staff.length})`} />
      <Card>
        {staff.map(memberRow)}
        {/* Always under the last staff member; there's no limit on staff. */}
        <View style={{ padding: 12, borderTopWidth: staff.length ? 1 : 0, borderColor: palette.line }}>
          <Button small kind="secondary" label="+ Add staff" onPress={() => void share('staff')} testID="add-staff" />
        </View>
      </Card>
      <Text style={{ color: palette.inkSoft, fontSize: 12, marginTop: 6 }}>
        Sends the team link. They create a login, choose Staff, and an admin approves them here.
      </Text>

      <SectionHeader title={`Players (${playerMembers.length})`} />
      <Card>
        {playerMembers.length ? playerMembers.map(memberRow) : <ListRow last title="No player logins yet" />}
        <View style={{ padding: 12, borderTopWidth: 1, borderColor: palette.line }}>
          <Button small kind="secondary" label="+ Add player" onPress={() => void share('a player')} />
        </View>
      </Card>

      <SectionHeader title={`Fans (${fans.length})`} />
      <Card>
        {fans.length ? fans.map(memberRow) : <ListRow last title="No fans yet" />}
        <View style={{ padding: 12, borderTopWidth: 1, borderColor: palette.line }}>
          <Button small kind="secondary" label="+ Add fan" onPress={() => void share('a fan')} />
        </View>
      </Card>
    </ScrollView>
  );
}
