/**
 * Logins and team membership.
 *
 * - A login has a name and an email (with password) or a phone number (with
 *   a texted code). Supabase Auth handles both.
 * - A team is reached only through its private link. Holding the link lets
 *   you ask to join as staff, a player or a fan; staff approve players and
 *   fans, admins approve staff (see supabase/migrations).
 * - The membership this device last saw is kept on the device, so the app
 *   knows who you are and what you can see at the field with no signal.
 *
 * Without a configured cloud project (see ./config.ts) none of this runs and
 * the app works on this device only.
 */
import { useSyncExternalStore } from 'react';

import { clearStore, flush, getPersistence, setWriteGuard } from '@/data/store';
import { notify } from '@/features/common/confirm';
import type { Id } from '@/data/types';
import { supabaseBackend } from './backend';
import { cloudConfigured, JOIN_LINK_PREFIX } from './config';
import { syncEngine, type StartMode } from './engine';
import { getSupabase } from './supabase';

export type Role = 'admin' | 'staff' | 'player' | 'fan';
export type IndividualAccess = 'none' | 'self' | 'all';

export interface AudienceAccess {
  /** Individual player stats: none, only their own (players), or everyone's. */
  individual: IndividualAccess;
  /** Opponent scouting reports. */
  scouting: boolean;
  /** Follow games live on the chart (read-only). */
  live: boolean;
}

export interface TeamAccess {
  players: AudienceAccess;
  fans: AudienceAccess;
}

export const DEFAULT_ACCESS: TeamAccess = {
  players: { individual: 'self', scouting: false, live: true },
  fans: { individual: 'none', scouting: false, live: false },
};

/** This device's link to a team, saved on the device. */
export interface TeamLink {
  userId: string;
  clubId: string;
  clubName: string;
  role: Role;
  /** For players: which player record is theirs. */
  playerId?: Id;
  access: TeamAccess;
  joinCode?: string;
}

export interface Profile {
  userId: string;
  name: string;
  /** Email or phone the login uses. */
  contact: string;
}

export interface PendingRequest {
  clubId: string;
  clubName?: string;
  role: Exclude<Role, 'admin'>;
  status: 'pending' | 'declined';
}

export interface AccountState {
  /** False when no cloud project is configured: the app is device-only. */
  available: boolean;
  /** True once the saved login and team link have been read. */
  ready: boolean;
  profile?: Profile;
  team?: TeamLink;
  requests: PendingRequest[];
}

const LINK_KEY = 'account:link';
const PROFILE_KEY = 'account:profile';

let state: AccountState = { available: cloudConfigured, ready: !cloudConfigured, requests: [] };
const listeners = new Set<() => void>();
function set(patch: Partial<AccountState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
export function getAccount() {
  return state;
}
export function subscribeAccount(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
export function useAccount(): AccountState {
  return useSyncExternalStore(subscribeAccount, getAccount, getAccount);
}

export const canEditRole = (r: Role | undefined) => r === undefined || r === 'admin' || r === 'staff';

/** Can this device change team data? (No team link = device-only = yes.) */
export function canEdit(s: AccountState = state) {
  return canEditRole(s.team?.role);
}

// Players and fans can't change anything; while a new member's device is
// downloading the team for the first time, nothing is written either (so a
// default "Our Team" isn't created next to the real one).
let lastBlockedNotice = 0;
setWriteGuard(() => {
  if (!canEdit()) {
    if (Date.now() - lastBlockedNotice > 5000) {
      lastBlockedNotice = Date.now();
      notify('View only', 'Only coaches can chart or change team data.');
    }
    return false;
  }
  return !(state.team && syncEngine.status.initializing);
});

function sb() {
  const c = getSupabase();
  if (!c) throw new Error('Cloud sync is not set up in this build of the app.');
  return c;
}

function errText(e: unknown): string {
  const m = String((e as any)?.message ?? e);
  return m.replace(/^.*?ERROR:\s*/, '');
}

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().rpc(fn, args);
  if (error) throw new Error(errText(error.message));
  return data as T;
}

function profileFrom(user: any): Profile {
  return {
    userId: user.id,
    name: (user.user_metadata?.name as string) ?? '',
    contact: user.email || (user.phone ? `+${String(user.phone).replace(/^\+/, '')}` : ''),
  };
}

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

let initStarted = false;

/** Read the saved login and team link and resume syncing. Call once at app start. */
export async function initAccount() {
  if (initStarted || !cloudConfigured) return;
  initStarted = true;
  const client = sb();
  const saved = (await getPersistence()?.load(LINK_KEY)) as TeamLink | undefined;
  const savedProfile = (await getPersistence()?.load(PROFILE_KEY)) as Profile | undefined;
  // At the field the session may have expired with no signal to renew it. The
  // saved team link is trusted anyway so charting keeps landing in the outbox;
  // pushes wait until the login refreshes.
  let user: any;
  try {
    const { data } = await client.auth.getSession();
    user = data.session?.user;
  } catch {
    user = undefined;
  }
  if (saved && (!user || saved.userId === user.id)) {
    set({ profile: user ? profileFrom(user) : savedProfile, team: saved });
    void startSync(saved, 'resume');
  } else if (user) {
    set({ profile: profileFrom(user) });
  }
  set({ ready: true });
  client.auth.onAuthStateChange((_event, session) => {
    const u = session?.user;
    if (!u) return;
    set({ profile: profileFrom(u) });
    void getPersistence()?.save(PROFILE_KEY, profileFrom(u));
    // A refreshed login: send anything that was waiting on it.
    if (state.team) void syncEngine.syncNow();
  });
  if (user) void refreshMembership();
}

async function startSync(link: TeamLink, mode: StartMode) {
  const client = getSupabase();
  if (!client) return;
  await syncEngine.start(supabaseBackend(client, link.clubId), link.clubId, mode, {
    readOnly: !canEditRole(link.role),
  });
}

async function saveLink(link: TeamLink | undefined) {
  await getPersistence()?.save(LINK_KEY, link ?? null);
  if (state.profile) await getPersistence()?.save(PROFILE_KEY, link ? state.profile : null);
  set({ team: link });
}

// ---------------------------------------------------------------------------
// Sign in / sign up
// ---------------------------------------------------------------------------

/** Create a login with name, email and password. Returns true if signed in
 * right away, false if the email must be confirmed first. */
export async function signUpWithEmail(name: string, email: string, password: string): Promise<boolean> {
  const { data, error } = await sb().auth.signUp({
    email: email.trim(),
    password,
    options: { data: { name: name.trim() } },
  });
  if (error) throw new Error(error.message);
  if (data.session?.user) {
    set({ profile: profileFrom(data.session.user) });
    await refreshMembership();
    return true;
  }
  return false;
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.message);
  set({ profile: profileFrom(data.user) });
  await refreshMembership();
}

/** Phone numbers in E.164 form: +1 for a 10-digit US number typed without it. */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return `+${digits}`;
}

/** Text a sign-in code. Creates the login on first use (with the name). */
export async function sendPhoneCode(phone: string, name?: string) {
  const { error } = await sb().auth.signInWithOtp({
    phone: normalizePhone(phone),
    options: name ? { data: { name: name.trim() } } : undefined,
  });
  if (error) throw new Error(error.message);
}

export async function verifyPhoneCode(phone: string, code: string) {
  const { data, error } = await sb().auth.verifyOtp({ phone: normalizePhone(phone), token: code.trim(), type: 'sms' });
  if (error) throw new Error(error.message);
  if (data.user) set({ profile: profileFrom(data.user) });
  await refreshMembership();
}

export async function updateMyName(name: string) {
  const { data, error } = await sb().auth.updateUser({ data: { name: name.trim() } });
  if (error) throw new Error(error.message);
  if (data.user) set({ profile: profileFrom(data.user) });
  if (state.team) await rpc('set_my_name', { p_club: state.team.clubId, p_name: name });
}

/** Sign out. The team's data is removed from this device. */
export async function signOut() {
  syncEngine.stop();
  await syncEngine.forget();
  if (state.team) {
    clearStore();
    await flush();
  }
  await saveLink(undefined);
  await getSupabase()?.auth.signOut();
  set({ profile: undefined, requests: [] });
}

// ---------------------------------------------------------------------------
// Membership
// ---------------------------------------------------------------------------

/**
 * Ask the server which team this login is on (and any requests waiting).
 * Links the device when a request has been approved; unlinks it if this
 * login was removed from the team. Quietly does nothing when offline.
 */
export async function refreshMembership(): Promise<void> {
  const client = getSupabase();
  if (!client || !state.profile) return;
  // Without a live session the server would just return nothing; don't
  // mistake that for having been removed from the team.
  const { data: sess } = await client.auth.getSession().catch(() => ({ data: { session: null } }));
  if (!sess.session) return;
  const userId = sess.session.user.id;
  const [{ data: mems, error: e1 }, { data: reqs, error: e2 }] = await Promise.all([
    client
      .from('members')
      .select('club_id, role, player_id, added_at, clubs(name, access, join_code)')
      .eq('user_id', userId)
      .order('added_at', { ascending: true }),
    client.from('join_requests').select('club_id, role, status').eq('user_id', userId),
  ]);
  if (e1 || e2) return; // offline or server trouble: keep what we know
  set({
    requests: (reqs ?? []).map((r: any) => ({ clubId: r.club_id, role: r.role, status: r.status })),
  });

  const current = state.team;
  const rows = (mems ?? []) as any[];
  const row = rows.find((r) => r.club_id === current?.clubId) ?? rows[0];
  if (!row) {
    if (current && current.userId === userId) {
      // Removed from the team: take its data off this device.
      await leaveLocally();
    }
    return;
  }
  const club = Array.isArray(row.clubs) ? row.clubs[0] : row.clubs;
  const link: TeamLink = {
    userId,
    clubId: row.club_id,
    clubName: club?.name ?? 'Team',
    role: row.role,
    playerId: row.player_id ?? undefined,
    access: { ...DEFAULT_ACCESS, ...(club?.access ?? {}) },
    joinCode: club?.join_code ?? undefined,
  };
  const isNewLink = !current || current.clubId !== link.clubId || current.userId !== userId;
  const roleChanged = !!current && current.role !== link.role;
  await saveLink(link);
  if (isNewLink) {
    // Joining an existing team: this device takes the team's data.
    syncEngine.stop();
    clearStore();
    await flush();
    await startSync(link, 'download');
  } else if (roleChanged || !syncEngine.isRunning) {
    await startSync(link, 'resume');
  }
}

async function leaveLocally() {
  await syncEngine.forget();
  clearStore();
  await flush();
  await saveLink(undefined);
}

/** Start a new team with this login as its admin, uploading this device's data. */
export async function createTeam(teamName: string) {
  if (!state.profile) throw new Error('Sign in first');
  const clubId = await rpc<string>('create_club', { p_name: teamName, p_my_name: state.profile.name });
  const link: TeamLink = {
    userId: state.profile.userId,
    clubId,
    clubName: teamName,
    role: 'admin',
    access: DEFAULT_ACCESS,
  };
  await saveLink(link);
  await startSync(link, 'upload');
  await refreshMembership();
}

/** Leave the team. Its data is removed from this device. */
export async function leaveTeam() {
  const t = state.team;
  if (!t) return;
  await rpc('remove_member', { p_club: t.clubId, p_user: t.userId });
  await leaveLocally();
}

// ---------------------------------------------------------------------------
// Team link and join requests
// ---------------------------------------------------------------------------

export function teamLinkFor(code: string) {
  return `${JOIN_LINK_PREFIX}${code}`;
}

/** Pull the code out of a pasted team link (or a bare code). */
export function parseJoinCode(input: string): string | undefined {
  const s = input.trim();
  const m = s.match(/join\/([0-9a-f]{16,64})/i) ?? s.match(/^([0-9a-f]{16,64})$/i);
  return m ? m[1].toLowerCase() : undefined;
}

export interface JoinInfo {
  clubId: string;
  clubName: string;
  players: { id: Id; firstName: string; lastName: string; number?: string; taken: boolean }[];
  myRole?: Role;
  myRequestRole?: Exclude<Role, 'admin'>;
  myRequestStatus?: 'pending' | 'declined';
}

export async function getJoinInfo(code: string): Promise<JoinInfo> {
  const rows = await rpc<any[]>('join_info', { p_code: code });
  const r = rows?.[0];
  if (!r) throw new Error('That team link is not valid. Ask the team for a new one.');
  return {
    clubId: r.club_id,
    clubName: r.club_name,
    players: r.players ?? [],
    myRole: r.my_role ?? undefined,
    myRequestRole: r.my_request_role ?? undefined,
    myRequestStatus: r.my_request_status ?? undefined,
  };
}

export async function requestToJoin(code: string, role: Exclude<Role, 'admin'>, playerId?: Id) {
  await rpc('request_join', {
    p_code: code,
    p_role: role,
    p_player: role === 'player' ? playerId : null,
    p_name: state.profile?.name ?? '',
  });
  await refreshMembership();
}

export async function cancelMyRequest(clubId: string) {
  await rpc('cancel_request', { p_club: clubId });
  await refreshMembership();
}

// ---------------------------------------------------------------------------
// Team management (admins and staff)
// ---------------------------------------------------------------------------

export interface Member {
  userId: string;
  role: Role;
  playerId?: Id;
  name: string;
  contact: string;
  addedAt: string;
}

export interface JoinRequest {
  id: string;
  userId: string;
  role: Exclude<Role, 'admin'>;
  playerId?: Id;
  name: string;
  contact: string;
  status: 'pending' | 'declined';
  createdAt: string;
}

export async function loadMembers(clubId: string): Promise<{ members: Member[]; requests: JoinRequest[] }> {
  const client = sb();
  const [{ data: m, error: e1 }, { data: r, error: e2 }] = await Promise.all([
    client.from('members').select('*').eq('club_id', clubId).order('added_at', { ascending: true }),
    client.from('join_requests').select('*').eq('club_id', clubId).order('created_at', { ascending: true }),
  ]);
  if (e1) throw new Error(e1.message);
  if (e2) throw new Error(e2.message);
  return {
    members: (m ?? []).map((x: any) => ({
      userId: x.user_id,
      role: x.role,
      playerId: x.player_id ?? undefined,
      name: x.name,
      contact: x.contact,
      addedAt: x.added_at,
    })),
    requests: (r ?? []).map((x: any) => ({
      id: x.id,
      userId: x.user_id,
      role: x.role,
      playerId: x.player_id ?? undefined,
      name: x.name,
      contact: x.contact,
      status: x.status,
      createdAt: x.created_at,
    })),
  };
}

export const approveRequest = (id: string) => rpc('approve_request', { p_request: id });
export const declineRequest = (id: string) => rpc('decline_request', { p_request: id });
export const removeMember = (clubId: string, userId: string) =>
  rpc('remove_member', { p_club: clubId, p_user: userId });
export const setMemberRole = (clubId: string, userId: string, role: Role, playerId?: Id) =>
  rpc('set_member_role', { p_club: clubId, p_user: userId, p_role: role, p_player: playerId ?? null });

export async function resetTeamLink(): Promise<string> {
  const t = state.team;
  if (!t) throw new Error('Not on a team');
  const code = await rpc<string>('reset_join_code', { p_club: t.clubId });
  await saveLink({ ...t, joinCode: code });
  return code;
}

export async function saveAccess(access: TeamAccess) {
  const t = state.team;
  if (!t) throw new Error('Not on a team');
  await rpc('set_access', { p_club: t.clubId, p_access: access });
  await saveLink({ ...t, access });
}

/** Display labels. */
export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  staff: 'Staff',
  player: 'Player',
  fan: 'Fan',
};
