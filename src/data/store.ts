/**
 * App-wide data store.
 *
 * A small normalized in-memory database (one map per table, see Tables in
 * types.ts) that every screen reads through React hooks and that is saved to
 * device storage after every change (offline first; sync comes later).
 *
 * - Reads:   useTable('players'), useRecord('games', id), getTable('pitches')
 * - Writes:  upsert('players', player | player[]), remove('players', id | ids),
 *            updateSettings(partial), transact(() => { ...several writes })
 *
 * Writes are synchronous in memory; persistence is debounced and per table,
 * so a pitch tap costs one small write. Use the helpers in ./repo.ts to
 * create records with ids and timestamps.
 *
 * Cloud sync (src/sync/) listens to local writes through setChangeListener
 * and brings in other devices' changes with applyRemote, which does not
 * count as a local write.
 */
import { useSyncExternalStore } from 'react';

import { createPersistence, type Persistence } from './persistence';
import {
  TABLE_NAMES,
  type Id,
  type Settings,
  type TableName,
  type Tables,
} from './types';
import { DEFAULT_PITCH_TYPES } from './pitchTypes';

type TableMap<T> = Record<Id, T>;
export type DbState = {
  [K in TableName]: TableMap<Tables[K]>;
} & { settings: Settings };

function emptyState(): DbState {
  const s = {} as DbState;
  for (const t of TABLE_NAMES) (s as any)[t] = {};
  s.settings = { pitchTypes: DEFAULT_PITCH_TYPES, scoreboards: {} };
  return s;
}

let state: DbState = emptyState();
let loaded = false;
const listeners = new Set<() => void>();
const dirty = new Set<TableName | 'settings'>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let txDepth = 0;
let persistence: Persistence | null = null;

/** Which records a local write touched. 'settings' covers the team-wide
 * settings (pitch types, active season...); 'scoreboards' ids are game ids. */
export type ChangeKind = TableName | 'settings' | 'scoreboards';
type ChangeListener = (kind: ChangeKind, ids: Id[]) => void;
let changeListener: ChangeListener | null = null;
/** Read-only accounts (players, fans): local writes are refused. */
let writeGuard: (() => boolean) | null = null;

/** Set by the sync engine to hear about every local write. */
export function setChangeListener(l: ChangeListener | null) {
  changeListener = l;
}

/** Set a check that returns false when this device may not change data. */
export function setWriteGuard(g: (() => boolean) | null) {
  writeGuard = g;
}

function canWrite() {
  return !writeGuard || writeGuard();
}

function changed(kind: ChangeKind, ids: Id[]) {
  if (changeListener && ids.length) changeListener(kind, ids);
}

/** Cached arrays per table so hooks get stable references between changes. */
const arrayCache = new Map<TableName, unknown[]>();

function emit() {
  if (txDepth > 0) return;
  for (const l of listeners) l();
}

function scheduleSave() {
  if (!persistence) return;
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void flush();
  }, 150);
}

/** Write any pending changes to storage now. */
export async function flush(): Promise<void> {
  if (!persistence) return;
  const tables = [...dirty];
  dirty.clear();
  await Promise.all(
    tables.map((t) => persistence!.save(t, t === 'settings' ? state.settings : state[t])),
  );
}

function markDirty(t: TableName | 'settings') {
  dirty.add(t);
  if (t !== 'settings') arrayCache.delete(t);
  scheduleSave();
}

/** Load everything from device storage. Call once at app start. */
export async function loadStore(p: Persistence = createPersistence()): Promise<void> {
  persistence = p;
  const next = emptyState();
  for (const t of TABLE_NAMES) {
    const saved = await p.load(t);
    if (saved) (next as any)[t] = saved;
  }
  const settings = await p.load('settings');
  if (settings) next.settings = { ...next.settings, ...(settings as Settings) };
  state = next;
  arrayCache.clear();
  loaded = true;
  emit();
}

/** For tests: reset to an empty store with optional persistence. */
export function resetStore(p: Persistence | null = null) {
  state = emptyState();
  arrayCache.clear();
  dirty.clear();
  persistence = p;
  loaded = true;
  emit();
}

/** The device storage the store saves to (sync keeps its own state there too). */
export function getPersistence(): Persistence | null {
  return persistence;
}

export function isLoaded() {
  return loaded;
}

export function getState(): DbState {
  return state;
}

export function getTable<K extends TableName>(t: K): Tables[K][] {
  let arr = arrayCache.get(t) as Tables[K][] | undefined;
  if (!arr) {
    arr = Object.values(state[t]) as Tables[K][];
    arrayCache.set(t, arr);
  }
  return arr;
}

export function getRecord<K extends TableName>(t: K, id: Id | undefined): Tables[K] | undefined {
  return id ? (state[t][id] as Tables[K] | undefined) : undefined;
}

export function getSettings(): Settings {
  return state.settings;
}

export function upsert<K extends TableName>(t: K, records: Tables[K] | Tables[K][]) {
  const list = Array.isArray(records) ? records : [records];
  if (list.length === 0 || !canWrite()) return;
  const table = { ...state[t] };
  for (const r of list) table[r.id] = r as any;
  state = { ...state, [t]: table };
  markDirty(t);
  changed(t, list.map((r) => r.id));
  emit();
}

export function remove<K extends TableName>(t: K, ids: Id | Id[]) {
  const list = Array.isArray(ids) ? ids : [ids];
  if (!canWrite()) return;
  const table = { ...state[t] };
  const gone: Id[] = [];
  for (const id of list) {
    if (table[id]) {
      delete table[id];
      gone.push(id);
    }
  }
  if (!gone.length) return;
  state = { ...state, [t]: table };
  markDirty(t);
  changed(t, gone);
  emit();
}

export function updateSettings(patch: Partial<Settings>) {
  if (!canWrite()) return;
  const prev = state.settings;
  state = { ...state, settings: { ...prev, ...patch } };
  markDirty('settings');
  if (Object.keys(patch).some((k) => k !== 'scoreboards')) changed('settings', [TEAM_SETTINGS_ID]);
  if (patch.scoreboards) {
    const next = patch.scoreboards;
    const ids = new Set<Id>();
    for (const id of Object.keys(next)) if (next[id] !== prev.scoreboards[id]) ids.add(id);
    for (const id of Object.keys(prev.scoreboards)) if (!(id in next)) ids.add(id);
    changed('scoreboards', [...ids]);
  }
  emit();
}

/** Id of the single synced record that holds team-wide settings. */
export const TEAM_SETTINGS_ID = 'team';

/** Team-wide settings, without the per-game scoreboards. */
export function teamSettings(s: Settings = state.settings): Omit<Settings, 'scoreboards'> {
  const { scoreboards: _sb, ...rest } = s;
  return rest;
}

/** One change from another device: a record's new value, or null if deleted. */
export interface RemoteChange {
  kind: ChangeKind;
  id: Id;
  data: unknown | null;
}

/**
 * Bring in changes from the cloud. Saved to the device like any write, but
 * not reported to the change listener (they came from the server).
 */
export function applyRemote(changes: RemoteChange[]) {
  if (!changes.length) return;
  const next: DbState = { ...state };
  const touched = new Set<TableName>();
  let settingsTouched = false;
  for (const c of changes) {
    if (c.kind === 'settings') {
      if (c.id !== TEAM_SETTINGS_ID || !c.data) continue;
      next.settings = { ...next.settings, ...(c.data as Partial<Settings>), scoreboards: next.settings.scoreboards };
      settingsTouched = true;
    } else if (c.kind === 'scoreboards') {
      const sbs = { ...next.settings.scoreboards };
      if (c.data) sbs[c.id] = c.data as Settings['scoreboards'][string];
      else delete sbs[c.id];
      next.settings = { ...next.settings, scoreboards: sbs };
      settingsTouched = true;
    } else if ((TABLE_NAMES as string[]).includes(c.kind)) {
      const t = c.kind;
      if (!touched.has(t)) {
        (next as any)[t] = { ...state[t] };
        touched.add(t);
      }
      const table = next[t] as TableMap<unknown>;
      if (c.data) table[c.id] = c.data;
      else delete table[c.id];
    }
  }
  state = next;
  for (const t of touched) markDirty(t);
  if (settingsTouched) markDirty('settings');
  emit();
}

/** Wipe every record on this device (used when signing out of a team or
 * replacing this device's data with the team's). */
export function clearStore() {
  state = emptyState();
  arrayCache.clear();
  for (const t of TABLE_NAMES) markDirty(t);
  markDirty('settings');
  emit();
}

/** Group several writes so listeners are notified once. */
export function transact<T>(fn: () => T): T {
  txDepth++;
  try {
    return fn();
  } finally {
    txDepth--;
    if (txDepth === 0) emit();
  }
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// ---------------------------------------------------------------------------
// React hooks
// ---------------------------------------------------------------------------

export function useDb<T>(selector: (s: DbState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

export function useTable<K extends TableName>(t: K): Tables[K][] {
  return useSyncExternalStore(subscribe, () => getTable(t), () => getTable(t));
}

export function useRecord<K extends TableName>(t: K, id: Id | undefined): Tables[K] | undefined {
  return useDb((s) => (id ? (s[t][id] as Tables[K] | undefined) : undefined));
}

export function useSettings(): Settings {
  return useDb((s) => s.settings);
}

export function useStoreLoaded(): boolean {
  return useSyncExternalStore(subscribe, () => loaded, () => loaded);
}

/** The whole database state; changes identity on every write. */
export function useDbState(): DbState {
  return useSyncExternalStore(subscribe, getState, getState);
}
