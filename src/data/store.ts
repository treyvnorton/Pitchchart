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
  if (list.length === 0) return;
  const table = { ...state[t] };
  for (const r of list) table[r.id] = r as any;
  state = { ...state, [t]: table };
  markDirty(t);
  emit();
}

export function remove<K extends TableName>(t: K, ids: Id | Id[]) {
  const list = Array.isArray(ids) ? ids : [ids];
  const table = { ...state[t] };
  let changed = false;
  for (const id of list) {
    if (table[id]) {
      delete table[id];
      changed = true;
    }
  }
  if (!changed) return;
  state = { ...state, [t]: table };
  markDirty(t);
  emit();
}

export function updateSettings(patch: Partial<Settings>) {
  state = { ...state, settings: { ...state.settings, ...patch } };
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
