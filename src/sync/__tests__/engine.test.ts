import { memoryPersistence } from '@/data/persistence';
import { create, ensureOurTeam, getScoreboard, setScoreboard, update } from '@/data/repo';
import { flush, getRecord, getSettings, getTable, loadStore, remove, resetStore, updateSettings } from '@/data/store';
import { SyncEngine, type Cursor, type PullRow, type PushRow, type SyncBackend } from '../engine';

/** An in-memory stand-in for the records table and pull_records(). */
function fakeServer() {
  const rows = new Map<string, PullRow>();
  let clock = Date.parse('2027-03-01T15:00:00Z');
  let online = true;
  const stamp = () => new Date(++clock).toISOString();
  const sorted = () =>
    [...rows.values()].sort((a, b) =>
      a.updated_at !== b.updated_at ? (a.updated_at < b.updated_at ? -1 : 1) : `${a.tbl}/${a.id}` < `${b.tbl}/${b.id}` ? -1 : 1,
    );
  const backend: SyncBackend = {
    async push(batch: PushRow[]) {
      if (!online) throw new Error('Network request failed');
      for (const r of batch) rows.set(`${r.tbl}/${r.id}`, { ...r, updated_at: stamp() });
    },
    async pull(after: Cursor | null, limit: number, back = 0) {
      if (!online) throw new Error('Network request failed');
      const all = sorted().filter((r) => {
        if (!after) return true;
        if (back > 0) return Date.parse(r.updated_at) > Date.parse(after.since) - back * 1000;
        const k = [r.updated_at, r.tbl, r.id];
        const c = [after.since, after.tbl, after.id];
        return k[0] > c[0] || (k[0] === c[0] && (k[1] > c[1] || (k[1] === c[1] && k[2] > c[2])));
      });
      return all.slice(0, limit);
    },
  };
  return {
    backend,
    rows,
    setOnline: (v: boolean) => (online = v),
    /** Another device writes straight to the server. */
    write: (tbl: string, id: string, data: unknown) =>
      rows.set(`${tbl}/${id}`, { tbl: tbl as any, id, data, deleted: data === null, updated_at: stamp() }),
  };
}

const opts = { interval: 0, pushDelay: 5 };

/** Switch the app's store to another device's saved data. */
async function useDevice(p: ReturnType<typeof memoryPersistence>) {
  await flush();
  await loadStore(p);
}

describe('sync engine', () => {
  it('uploads a device, downloads it on a second device, and syncs edits both ways', async () => {
    const server = fakeServer();
    const devA = memoryPersistence();
    const devB = memoryPersistence();

    // Device A charts offline first, then creates the team (upload).
    resetStore(devA);
    const us = ensureOurTeam();
    const p1 = create('players', { teamId: us.id, firstName: 'Joe', lastName: 'Hitter', positions: [], active: true });
    const game = create('games', { teamId: us.id, opponentId: 'opp', date: '2027-03-01', homeAway: 'home', inningsScheduled: 7, status: 'in_progress' });
    setScoreboard({ ...getScoreboard(game.id), outs: 2, on1: true });
    create('players', { id: 'sample-x', teamId: us.id, firstName: 'Sample', lastName: 'Only', positions: [], active: true });

    const a = new SyncEngine({ ...opts, storage: devA });
    await a.start(server.backend, 'club1', 'upload');
    expect(a.status.pending).toBe(0);
    expect(server.rows.has(`players/${p1.id}`)).toBe(true);
    expect(server.rows.has('players/sample-x')).toBe(false); // sample data stays local
    expect(server.rows.get(`scoreboards/${game.id}`)?.data).toMatchObject({ outs: 2, on1: true });
    expect(server.rows.get('settings/team')?.data).toMatchObject({ ourTeamId: us.id });
    a.stop();

    // Device B joins: starts empty and downloads everything.
    await useDevice(devB);
    const b = new SyncEngine({ ...opts, storage: devB });
    await b.start(server.backend, 'club1', 'download');
    expect(getRecord('players', p1.id)?.firstName).toBe('Joe');
    expect(getSettings().ourTeamId).toBe(us.id);
    expect(getScoreboard(game.id).outs).toBe(2);
    expect(getTable('teams')).toHaveLength(1);

    // B edits and deletes; the server gets both.
    update('players', p1.id, { number: '12' });
    const p2 = create('players', { teamId: us.id, firstName: 'Tmp', lastName: 'Guy', positions: [], active: true });
    await b.syncNow();
    remove('players', p2.id);
    await b.syncNow();
    expect(server.rows.get(`players/${p1.id}`)?.data).toMatchObject({ number: '12' });
    expect(server.rows.get(`players/${p2.id}`)?.deleted).toBe(true);
    b.stop();

    // A resumes and picks up B's changes, including the delete.
    await useDevice(devA);
    const a2 = new SyncEngine({ ...opts, storage: devA });
    await a2.start(server.backend, 'club1', 'resume');
    expect(getRecord('players', p1.id)?.number).toBe('12');
    expect(getRecord('players', p2.id)).toBeUndefined();
    expect(getRecord('players', 'sample-x')).toBeDefined();
    a2.stop();
  });

  it('keeps charting offline, saves the outbox across restarts, and pushes when back online', async () => {
    const server = fakeServer();
    const dev = memoryPersistence();
    resetStore(dev);
    const us = ensureOurTeam();
    const e = new SyncEngine({ ...opts, storage: dev });
    await e.start(server.backend, 'club1', 'upload');

    server.setOnline(false);
    const p = create('players', { teamId: us.id, firstName: 'Field', lastName: 'Day', positions: [], active: true });
    updateSettings({ activeSeasonId: 's1' });
    await e.syncNow();
    expect(e.status.phase).toBe('offline');
    expect(e.status.pending).toBe(2);

    // App closes at the field and reopens later.
    e.stop();
    await useDevice(dev);
    await new Promise((r) => setTimeout(r, 250)); // let the outbox save
    const e2 = new SyncEngine({ ...opts, storage: dev });
    server.setOnline(true);
    await e2.start(server.backend, 'club1', 'resume');
    expect(e2.status.phase).toBe('idle');
    expect(e2.status.pending).toBe(0);
    expect(server.rows.has(`players/${p.id}`)).toBe(true);
    expect(server.rows.get('settings/team')?.data).toMatchObject({ activeSeasonId: 's1' });
    e2.stop();
  });

  it('a pending local edit wins over an older server copy, then the latest edit lands everywhere', async () => {
    const server = fakeServer();
    const dev = memoryPersistence();
    resetStore(dev);
    const us = ensureOurTeam();
    const p = create('players', { teamId: us.id, firstName: 'A', lastName: 'B', positions: [], active: true });
    const e = new SyncEngine({ ...opts, storage: dev });
    await e.start(server.backend, 'club1', 'upload');

    // Someone else changes the number, then this device changes it while offline.
    server.write('players', p.id, { ...getRecord('players', p.id), number: '5' });
    server.setOnline(false);
    update('players', p.id, { number: '9' });
    await e.syncNow();
    expect(getRecord('players', p.id)?.number).toBe('9');
    server.setOnline(true);
    await e.syncNow();
    expect(getRecord('players', p.id)?.number).toBe('9');
    expect((server.rows.get(`players/${p.id}`)?.data as any).number).toBe('9');

    // A later change from another device comes down.
    server.write('players', p.id, { ...getRecord('players', p.id), number: '22' });
    await e.syncNow();
    expect(getRecord('players', p.id)?.number).toBe('22');
    e.stop();
  });

  it('read-only members download but never push', async () => {
    const server = fakeServer();
    server.write('teams', 't1', { id: 't1', name: 'Eagles', shortName: 'EAG', isOurs: true });
    const dev = memoryPersistence();
    resetStore(dev);
    const e = new SyncEngine({ ...opts, storage: dev });
    await e.start(server.backend, 'club1', 'download', { readOnly: true });
    expect(getRecord('teams', 't1')?.name).toBe('Eagles');
    const before = server.rows.size;
    create('players', { teamId: 't1', firstName: 'X', lastName: 'Y', positions: [], active: true });
    await e.syncNow();
    expect(server.rows.size).toBe(before);
    expect(e.status.pending).toBe(0);
    e.stop();
  });
});
