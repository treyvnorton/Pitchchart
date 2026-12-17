/**
 * One charter per game (spec: Platform). When a signed-in staff member opens
 * a game's chart, this device claims it. If another device charted it in the
 * last 10 minutes, the chart opens read-only and follows along live, with a
 * button to take over. With no signal, charting is always allowed: the field
 * comes first, and the pitches sync later.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import { newId } from '@/data/repo';
import { canEditRole, useAccount } from './account';
import { getSupabase } from './supabase';

const DEVICE_KEY = 'pitchchart:device-id';
let deviceId: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (deviceId) return deviceId;
  const saved = await AsyncStorage.getItem(DEVICE_KEY);
  deviceId = saved ?? newId();
  if (!saved) await AsyncStorage.setItem(DEVICE_KEY, deviceId);
  return deviceId;
}

export type CharterMode =
  /** This device charts the game (also when signed out or offline). */
  | 'charting'
  /** Another device is charting: read-only, follows along. */
  | 'following'
  /** A player or fan: read-only. */
  | 'viewing';

export interface CharterState {
  mode: CharterMode;
  /** Who is charting, when it is someone else. */
  holderName?: string;
  takeOver: () => Promise<void>;
}

const HEARTBEAT_MS = 60_000;

export function useCharter(gameId: string | undefined): CharterState {
  const account = useAccount();
  const team = account.team;
  const editor = canEditRole(team?.role);
  const [mode, setMode] = useState<CharterMode>(editor ? 'charting' : 'viewing');
  const [holderName, setHolderName] = useState<string | undefined>();
  const mounted = useRef(true);

  const claim = useCallback(
    async (force: boolean) => {
      const client = getSupabase();
      if (!client || !team || !gameId || !editor) return;
      const device = await getDeviceId();
      const { data, error } = await client.rpc('claim_charter', {
        p_club: team.clubId,
        p_game: gameId,
        p_device: device,
        p_name: account.profile?.name ?? '',
        p_force: force,
      });
      if (!mounted.current) return;
      if (error) return; // offline: keep charting
      const holder = (data as any[])?.[0];
      if (!holder || holder.device_id === device) {
        setMode('charting');
        setHolderName(undefined);
      } else {
        setMode('following');
        setHolderName(holder.name || 'Another coach');
      }
    },
    [team, gameId, editor, account.profile?.name],
  );

  useEffect(() => {
    mounted.current = true;
    if (!editor) {
      setMode('viewing');
      return;
    }
    if (!team || !gameId) {
      setMode('charting');
      return;
    }
    void claim(false);
    // Heartbeat while charting; while following, notice when the game frees up.
    const t = setInterval(() => void claim(false), HEARTBEAT_MS);
    return () => {
      mounted.current = false;
      clearInterval(t);
      void (async () => {
        const client = getSupabase();
        if (!client) return;
        await client.rpc('release_charter', { p_club: team.clubId, p_game: gameId, p_device: await getDeviceId() });
      })();
    };
  }, [team, gameId, editor, claim]);

  return { mode, holderName, takeOver: () => claim(true) };
}
