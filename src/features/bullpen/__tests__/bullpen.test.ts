import { ensureOurTeam } from '@/data/repo';
import { getTable, resetStore } from '@/data/store';
import type { PitchTypeCode } from '@/data/types';
import { addPlayer, deleteOrDeactivatePlayer } from '@/features/teams/actions';
import { bullpenByPitcher, bullpenSummary, bullpenTrend, fmtPct } from '@/stats/bullpen';
import { deleteBullpen, pitchesOf, recordBullpenPitch, startBullpen, undoBullpenPitch } from '../actions';

beforeEach(() => resetStore(null));

const P = (lastName: string) => ({ firstName: 'A', lastName, positions: ['P' as const] });

function throwSeq(bullpenId: string, seq: [PitchTypeCode, boolean][]) {
  const b = getTable('bullpens').find((x) => x.id === bullpenId)!;
  for (const [t, k] of seq) recordBullpenPitch(b, t, k);
}

describe('bullpens', () => {
  it('records, numbers and undoes pitches', () => {
    const us = ensureOurTeam();
    const ace = addPlayer(us.id, P('Ace'), null);
    const b = startBullpen({ pitcherId: ace.id, date: '2027-02-01' });
    expect(b.status).toBe('in_progress');
    throwSeq(b.id, [['FB', true], ['FB', false], ['CB', true]]);
    expect(pitchesOf(b.id).map((p) => p.number)).toEqual([1, 2, 3]);
    expect(undoBullpenPitch(b.id)?.type).toBe('CB');
    expect(pitchesOf(b.id)).toHaveLength(2);
    // A pitcher with a bullpen is kept (deactivated), not deleted.
    expect(deleteOrDeactivatePlayer(ace.id)).toBe('deactivated');
    deleteBullpen(b.id);
    expect(getTable('bullpens')).toHaveLength(0);
    expect(getTable('bullpenPitches')).toHaveLength(0);
  });

  it('computes strike % and mix by pitch type, per session and per pitcher', () => {
    const us = ensureOurTeam();
    const ace = addPlayer(us.id, P('Ace'), null);
    const lefty = addPlayer(us.id, P('Lefty'), null);
    const b1 = startBullpen({ pitcherId: ace.id, date: '2027-02-01' });
    const b2 = startBullpen({ pitcherId: ace.id, date: '2027-02-08' });
    const b3 = startBullpen({ pitcherId: lefty.id, date: '2027-02-03' });
    throwSeq(b1.id, [['FB', true], ['FB', true], ['FB', false], ['CH', false]]);
    throwSeq(b2.id, [['FB', true], ['CH', true]]);
    throwSeq(b3.id, [['SL', false]]);
    const all = getTable('bullpenPitches');

    const s = bullpenSummary(all.filter((p) => p.bullpenId === b1.id));
    expect([s.pitches, s.strikes, s.balls]).toEqual([4, 2, 2]);
    expect(fmtPct(s.strikePct)).toBe('50%');
    expect(s.byType.map((r) => [r.type, r.pitches, fmtPct(r.mixPct), fmtPct(r.strikePct)])).toEqual([
      ['FB', 3, '75%', '67%'],
      ['CH', 1, '25%', '0%'],
    ]);

    const trend = bullpenTrend(getTable('bullpens').filter((b) => b.pitcherId === ace.id), all);
    expect(trend.map((t) => [t.bullpen.date, fmtPct(t.summary.strikePct)])).toEqual([
      ['2027-02-01', '50%'],
      ['2027-02-08', '100%'],
    ]);

    const staff = bullpenByPitcher(getTable('bullpens'), all);
    expect(staff.map((r) => [r.pitcherId, r.sessions, r.summary.pitches, r.lastDate])).toEqual([
      [ace.id, 2, 6, '2027-02-08'],
      [lefty.id, 1, 1, '2027-02-03'],
    ]);
    expect(fmtPct(bullpenSummary([]).strikePct)).toBe('–');
  });
});
