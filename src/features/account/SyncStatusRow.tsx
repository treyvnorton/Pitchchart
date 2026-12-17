/** One line saying whether this device's changes are safely in the cloud. */
import { useSyncExternalStore } from 'react';
import { Text } from 'react-native';

import { palette } from '@/features/common/ui';
import { syncEngine, type SyncStatus } from '@/sync/engine';

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => syncEngine.subscribe(l),
    () => syncEngine.status,
    () => syncEngine.status,
  );
}

function ago(iso?: string) {
  if (!iso) return '';
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hr ago` : new Date(iso).toLocaleDateString();
}

export function syncStatusText(s: SyncStatus): { text: string; tone: 'ok' | 'warn' | 'bad' } {
  const waiting = s.pending ? `${s.pending} change${s.pending === 1 ? '' : 's'} saved on this device, waiting to sync` : '';
  if (s.phase === 'off') return { text: 'Not syncing', tone: 'warn' };
  if (s.initializing) return { text: 'Downloading the team’s data…', tone: 'warn' };
  if (s.phase === 'offline') return { text: waiting || 'Offline. Everything is saved on this device.', tone: 'warn' };
  if (s.phase === 'error') return { text: `Sync problem: ${s.error ?? 'unknown'}${waiting ? ` · ${waiting}` : ''}`, tone: 'bad' };
  if (s.phase === 'syncing') return { text: waiting ? `Syncing · ${waiting}` : 'Syncing…', tone: 'ok' };
  if (s.pending) return { text: waiting, tone: 'warn' };
  return { text: `All changes synced${s.lastSyncedAt ? ` · ${ago(s.lastSyncedAt)}` : ''}`, tone: 'ok' };
}

export function SyncStatusText() {
  const s = useSyncStatus();
  const { text, tone } = syncStatusText(s);
  return (
    <Text style={{ color: tone === 'ok' ? palette.win : tone === 'bad' ? palette.loss : palette.live, fontSize: 13 }}>{text}</Text>
  );
}
