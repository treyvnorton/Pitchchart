import { create, ensureOurTeam } from '../repo';
import { flush, getTable, loadStore, resetStore } from '../store';
import { memoryPersistence } from '../persistence';

describe('store', () => {
  it('creates, persists and reloads records', async () => {
    const p = memoryPersistence();
    resetStore(p);
    const team = ensureOurTeam();
    create('players', { teamId: team.id, firstName: 'A', lastName: 'B', positions: [], active: true });
    await flush();
    resetStore(null);
    expect(getTable('players')).toHaveLength(0);
    await loadStore(p);
    expect(getTable('players')).toHaveLength(1);
    expect(ensureOurTeam().id).toBe(team.id);
  });
});
