/**
 * Offline-first sync between this device's store and the team's cloud copy.
 *
 * - Every local write lands in an outbox (table + id), saved on the device,
 *   so nothing is lost if the app closes at the field with no signal.
 * - When online, the outbox is pushed: the current value of each record (or a
 *   tombstone if it was deleted) is upserted to the server.
 * - Then changes from other devices are pulled, in server order, from a saved
 *   cursor. A record still waiting in the outbox keeps the local value; it is
 *   pushed next, so the latest edit wins.
 *
 * The server is reached through a SyncBackend so the engine can be tested
 * without a network (see __tests__/engine.test.ts).
 */
import {
  applyRemote,
  getPersistence,
  getState,
  setChangeListener,
  teamSettings,
  TEAM_SETTINGS_ID,
  type ChangeKind,
  type RemoteChange,
} from '@/data/store';
import { TABLE_NAMES, type Id } from '@/data/types';
import type { Persistence } from '@/data/persistence';

export interface PushRow {
  tbl: ChangeKind;
  id: Id;
  data: unknown | null;
  deleted: boolean;
}

export interface PullRow extends PushRow {
  updated_at: string;
}

export interface Cursor {
  since: string;
  tbl: string;
  id: string;
}

export interface SyncBackend {
  push(rows: PushRow[]): Promise<void>;
  /**
   * Rows strictly after the cursor (or all rows), oldest first. With
   * backSeconds, starts that many seconds before the cursor's time instead,
   * so a write that reached the server late is never missed.
   */
  pull(after: Cursor | null, limit: number, backSeconds?: number): Promise<PullRow[]>;
  /** Optional: call back when another device changes something. Returns an unsubscribe. */
  subscribe?(onChange: () => void): () => void;
}

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatus {
  phase: SyncPhase;
  /** Local changes not yet on the server. */
  pending: number;
  lastSyncedAt?: string;
  error?: string;
  /** True until this device has downloaded the team's data once. */
  initializing: boolean;
}

/** How a device starts syncing with a team. */
export type StartMode =
  /** Keep syncing from where this device left off. */
  | 'resume'
  /** Send everything on this device up (the person who creates the team). */
  | 'upload'
  /** Download the team's data; this device's own data has already been cleared. */
  | 'download';

interface SavedState {
  clubId: string;
  cursor: Cursor | null;
  outbox: string[];
  initialized: boolean;
}

const STATE_KEY = 'sync:state';
const PUSH_BATCH = 200;
const PULL_BATCH = 500;
/** Re-read a little behind the cursor each round so a slow server write is never missed. */
const OVERLAP_SECONDS = 15;

/** Records that never leave the device (sample games for previewing reports). */
export function isLocalOnly(id: string) {
  return id.startsWith('sample-');
}

const key = (kind: ChangeKind, id: Id) => `${kind}\u0000${id}`;
const unkey = (k: string): [ChangeKind, Id] => {
  const i = k.indexOf('\u0000');
  return [k.slice(0, i) as ChangeKind, k.slice(i + 1)];
};

/** The current value of a record on this device, or null if it no longer exists. */
export function localValue(kind: ChangeKind, id: Id): unknown | null {
  const s = getState();
  if (kind === 'settings') return id === TEAM_SETTINGS_ID ? teamSettings(s.settings) : null;
  if (kind === 'scoreboards') return s.settings.scoreboards[id] ?? null;
  return (s[kind] as Record<Id, unknown>)[id] ?? null;
}

/** Every record on this device, as outbox keys (for the first upload). */
function allLocalKeys(): string[] {
  const s = getState();
  const keys: string[] = [key('settings', TEAM_SETTINGS_ID)];
  for (const t of TABLE_NAMES) for (const id of Object.keys(s[t])) if (!isLocalOnly(id)) keys.push(key(t, id));
  for (const id of Object.keys(s.settings.scoreboards)) if (!isLocalOnly(id)) keys.push(key('scoreboards', id));
  return keys;
}

function isNetworkError(e: unknown) {
  const msg = String((e as any)?.message ?? e);
  return /network|fetch|timed? ?out|offline|internet|connection|ECONN|ENOTFOUND/i.test(msg);
}

export interface EngineOptions {
  /** Read-only members (players, fans) only download. */
  readOnly?: boolean;
  /** Push soon after a local change (ms). */
  pushDelay?: number;
  /** Background check interval while running (ms); 0 to disable (tests). */
  interval?: number;
  storage?: Persistence | null;
  now?: () => number;
}

export class SyncEngine {
  private backend: SyncBackend | null = null;
  private clubId: string | null = null;
  private outbox = new Map<string, number>();
  private version = 0;
  private cursor: Cursor | null = null;
  private initialized = false;
  private running: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private unsub: (() => void) | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private opts: Required<Omit<EngineOptions, 'storage'>> & { storage: Persistence | null };
  private listeners = new Set<() => void>();
  status: SyncStatus = { phase: 'off', pending: 0, initializing: false };

  constructor(opts: EngineOptions = {}) {
    this.opts = {
      readOnly: false,
      pushDelay: 1500,
      interval: 20_000,
      storage: null,
      now: () => Date.now(),
      ...opts,
    };
  }

  private get storage() {
    return this.opts.storage ?? getPersistence();
  }

  // ---------------------------------------------------------------- status
  subscribe(l: () => void) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }
  private setStatus(patch: Partial<SyncStatus>) {
    this.status = { ...this.status, ...patch, pending: this.outbox.size };
    for (const l of this.listeners) l();
  }

  get isRunning() {
    return !!this.backend;
  }

  // ---------------------------------------------------------------- lifecycle
  /** Start syncing this device with a team. */
  async start(backend: SyncBackend, clubId: string, mode: StartMode, opts: { readOnly?: boolean } = {}) {
    this.stop();
    this.opts.readOnly = !!opts.readOnly;
    this.backend = backend;
    this.clubId = clubId;
    const saved = (await this.storage?.load(STATE_KEY)) as SavedState | undefined;
    const same = saved && saved.clubId === clubId;
    this.outbox.clear();
    this.cursor = null;
    this.initialized = false;
    if (mode === 'resume' && same) {
      for (const k of saved.outbox) this.outbox.set(k, ++this.version);
      this.cursor = saved.cursor;
      this.initialized = saved.initialized;
    } else if (mode === 'upload' && !this.opts.readOnly) {
      for (const k of allLocalKeys()) this.outbox.set(k, ++this.version);
      // This device's data is the team's starting point; nothing to wait for.
      this.initialized = true;
    }
    if (this.opts.readOnly) this.outbox.clear();
    setChangeListener((kind, ids) => this.onLocalChange(kind, ids));
    this.persist(true);
    this.setStatus({ phase: 'idle', initializing: !this.initialized, error: undefined });
    this.unsub = backend.subscribe?.(() => this.schedule(300)) ?? null;
    if (this.opts.interval > 0) this.ticker = setInterval(() => void this.syncNow(), this.opts.interval);
    await this.syncNow();
  }

  /** Stop syncing (sign out, leave team). Keeps nothing running. */
  stop() {
    setChangeListener(null);
    if (this.timer) clearTimeout(this.timer);
    if (this.ticker) clearInterval(this.ticker);
    this.unsub?.();
    this.timer = null;
    this.ticker = null;
    this.unsub = null;
    this.backend = null;
    this.setStatus({ phase: 'off', initializing: false });
  }

  /** Forget this device's sync state (after leaving a team). */
  async forget() {
    this.stop();
    this.outbox.clear();
    this.cursor = null;
    this.initialized = false;
    await this.storage?.save(STATE_KEY, null);
    this.setStatus({ phase: 'off' });
  }

  // ---------------------------------------------------------------- local changes
  private onLocalChange(kind: ChangeKind, ids: Id[]) {
    if (this.opts.readOnly) return;
    let added = false;
    for (const id of ids) {
      if (isLocalOnly(id)) continue;
      this.outbox.set(key(kind, id), ++this.version);
      added = true;
    }
    if (!added) return;
    this.persist();
    this.setStatus({});
    this.schedule(this.opts.pushDelay);
  }

  private schedule(ms: number) {
    if (!this.backend) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.syncNow();
    }, ms);
  }

  private persist(now = false) {
    const write = () => {
      this.saveTimer = null;
      if (!this.clubId) return;
      const s: SavedState = {
        clubId: this.clubId,
        cursor: this.cursor,
        outbox: [...this.outbox.keys()],
        initialized: this.initialized,
      };
      void this.storage?.save(STATE_KEY, s);
    };
    if (now) {
      if (this.saveTimer) clearTimeout(this.saveTimer);
      write();
    } else if (!this.saveTimer) {
      this.saveTimer = setTimeout(write, 200);
    }
  }

  // ---------------------------------------------------------------- sync rounds
  /** Push and pull now. Safe to call any time; overlapping calls are merged. */
  async syncNow(): Promise<void> {
    if (!this.backend) return;
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.round();
      } while (this.again && this.backend);
    })().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async round() {
    const backend = this.backend;
    if (!backend) return;
    this.setStatus({ phase: 'syncing' });
    try {
      await this.push(backend);
      await this.pull(backend);
      // Edits made while pulling go out in the same round.
      if (this.outbox.size && !this.opts.readOnly) await this.push(backend);
      if (!this.initialized) this.initialized = true;
      this.persist(true);
      this.setStatus({
        phase: 'idle',
        lastSyncedAt: new Date(this.opts.now()).toISOString(),
        error: undefined,
        initializing: false,
      });
    } catch (e) {
      this.persist(true);
      const offline = isNetworkError(e);
      this.setStatus({ phase: offline ? 'offline' : 'error', error: offline ? undefined : String((e as any)?.message ?? e) });
    }
  }

  private async push(backend: SyncBackend) {
    if (this.opts.readOnly) return;
    while (this.outbox.size && this.backend === backend) {
      const batch = [...this.outbox.entries()].slice(0, PUSH_BATCH);
      const rows: PushRow[] = batch.map(([k]) => {
        const [tbl, id] = unkey(k);
        const data = localValue(tbl, id);
        return { tbl, id, data, deleted: data === null };
      });
      await backend.push(rows);
      // Only clear entries that weren't changed again while we were pushing.
      for (const [k, v] of batch) if (this.outbox.get(k) === v) this.outbox.delete(k);
      this.persist();
      this.setStatus({});
    }
  }

  private async pull(backend: SyncBackend) {
    let after = this.cursor;
    let back = after ? OVERLAP_SECONDS : 0;
    for (;;) {
      const rows = await backend.pull(after, PULL_BATCH, back);
      if (this.backend !== backend) return;
      const changes: RemoteChange[] = [];
      for (const r of rows) {
        // A local edit still waiting to go up wins over the server's copy.
        if (this.outbox.has(key(r.tbl, r.id))) continue;
        if (isLocalOnly(r.id)) continue;
        changes.push({ kind: r.tbl, id: r.id, data: r.deleted ? null : r.data });
      }
      applyRemote(changes);
      if (rows.length) {
        // Rows come oldest first, so the last row read is the newest seen.
        const last = rows[rows.length - 1];
        after = { since: last.updated_at, tbl: last.tbl, id: last.id };
      }
      back = 0;
      if (rows.length < PULL_BATCH) break;
    }
    this.cursor = after;
  }
}

/** The app's one sync engine. */
export const syncEngine = new SyncEngine();
