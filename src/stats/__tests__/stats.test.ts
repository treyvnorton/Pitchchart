import { describe, expect, it } from '@jest/globals';

import { generateSampleData } from '@/features/stats/sampleData';
import type { Game, Pitch, PitchResult, PitchTypeCode, PlateAppearance, Player, Situation, Team } from '@/data/types';

import { derive, type Dataset } from '../derive';
import { filterPAs, filterPitches } from '../filters';
import { battingLine, formatIP, pitchCounts, pitchingLine } from '../metrics';
import {
  gameReport,
  hitterByPitchType,
  lineScore,
  pitchMixBy,
  pitchMixByCount,
  resultsByCount,
  scoutingReport,
  sprayChart,
  strikeRate,
  swingDecisions,
} from '../reports';

const base = { createdAt: '', updatedAt: '' };
const us: Team = { ...base, id: 'us', name: 'Us', shortName: 'US', isOurs: true };
const them: Team = { ...base, id: 'them', name: 'Them', shortName: 'TH', isOurs: false };
const player = (id: string, teamId: string, bats: 'L' | 'R' | 'S', throws: 'L' | 'R'): Player => ({
  ...base, id, teamId, firstName: id, lastName: id, bats, throws, positions: [], active: true,
});
const batter = player('b1', 'us', 'S', 'R');
const batter2 = player('b2', 'us', 'R', 'R');
const pitcherA = player('pA', 'them', 'L', 'L');
const pitcherB = player('pB', 'them', 'R', 'R');
const game: Game = {
  ...base, id: 'g1', seasonId: 's1', teamId: 'us', opponentId: 'them', date: '2027-03-01',
  homeAway: 'away', inningsScheduled: 7, status: 'final',
};
const sit = (p: Partial<Situation> = {}): Situation => ({
  inning: 1, half: 'top', ourRuns: 0, theirRuns: 0, outs: 0, on1: false, on2: false, on3: false, ...p,
});

let pid = 0;
function pa(id: string, b: Player, p: Player, result: PlateAppearance['result'], seq: [PitchTypeCode, PitchResult][], extra: Partial<PlateAppearance> = {}, s: Partial<Situation> = {}, pitcherPerPitch?: string[]) {
  const rec: PlateAppearance = {
    ...base, id, gameId: 'g1', battingTeamId: 'us', fieldingTeamId: 'them', inning: 1, half: 'top',
    batterId: b.id, pitcherId: p.id, spot: 1, column: 1, result, ...extra,
  };
  let balls = 0, strikes = 0;
  const pitches: Pitch[] = seq.map(([type, result], i) => {
    const out: Pitch = {
      ...base, id: `p${pid++}`, gameId: 'g1', plateAppearanceId: id, pitcherId: pitcherPerPitch?.[i] ?? p.id,
      batterId: b.id, battingTeamId: 'us', fieldingTeamId: 'them', number: i + 1, ballsBefore: balls,
      strikesBefore: strikes, type, result, spot: rec.spot, situation: sit(s),
    };
    if (result === 'B') balls++;
    else if (result === 'C' || result === 'S') strikes++;
    else if (result === 'F' && strikes < 2) strikes++;
    return out;
  });
  return { rec, pitches };
}

function dataset(): Dataset {
  const pas = [
    // b1 vs lefty A: walk on 3-1 after FB B, CB C, FB B, FB B, FB B
    pa('pa1', batter, pitcherA, 'BB', [['FB', 'B'], ['CB', 'C'], ['FB', 'B'], ['FB', 'B'], ['FB', 'B']]),
    // b2 strikes out swinging on a CB: 0-0 C, 0-1 F, 0-2 S
    pa('pa2', batter2, pitcherA, 'K', [['FB', 'C'], ['SL', 'F'], ['CB', 'S']], { spot: 2 }, { on1: true }),
    // b1 doubles on first pitch FB, RISP, 1 out; pitching change mid at-bat is not involved
    pa('pa3', batter, pitcherB, '2B', [['FB', 'X']], { spot: 1, column: 2, inning: 3, battedBallType: 'line', hitLocation: { x: 0.3, y: 0.7 } }, { inning: 3, outs: 1, on2: true, theirRuns: 2 }),
    // b2: pitching change mid at-bat. A throws 2 balls, B finishes with a groundout.
    pa('pa4', batter2, pitcherB, 'GO', [['FB', 'B'], ['FB', 'B'], ['CH', 'X']], { spot: 2, column: 2, inning: 3, battedBallType: 'ground', hitLocation: { x: -0.2, y: 0.3 }, notation: '6-3' }, { inning: 3, outs: 1 }, ['pA', 'pA', 'pB']),
    // third out on the bases: not a PA
    pa('pa5', batter, pitcherB, 'OUT_ON_BASES', [['FB', 'B']], { spot: 3, inning: 3 }, { inning: 3, outs: 2 }),
  ];
  return {
    teams: [us, them],
    seasons: [{ ...base, id: 's1', name: '2027', teamId: 'us', isActive: true }],
    players: [batter, batter2, pitcherA, pitcherB],
    games: [game],
    plateAppearances: pas.map((p) => p.rec),
    pitches: pas.flatMap((p) => p.pitches),
  };
}

describe('derive', () => {
  const d = derive(dataset());
  it('switch hitter bats opposite the pitcher', () => {
    const r1 = d.paRows.find((r) => r.pa.id === 'pa1')!;
    expect(r1.batterSide).toBe('R'); // vs lefty
    const r3 = d.paRows.find((r) => r.pa.id === 'pa3')!;
    expect(r3.batterSide).toBe('L');
  });
  it('tracks counts reached and final count', () => {
    const r1 = d.paRows.find((r) => r.pa.id === 'pa1')!;
    expect([...r1.countsReached].sort()).toEqual(['0-0', '1-0', '1-1', '2-1', '3-1']);
    expect(r1.finalCount).toBe('3-1');
  });
  it('splits a mid at-bat pitching change by pitch, result to the finisher', () => {
    const a = d.pitchRows.filter((r) => r.pitcher.id === 'pA');
    const b = d.pitchRows.filter((r) => r.pitcher.id === 'pB');
    expect(a).toHaveLength(10);
    expect(b).toHaveLength(3);
    const credited = d.paRows.filter((r) => r.pitcher.id === 'pB').map((r) => r.pa.id);
    expect(credited).toContain('pa4');
  });
});

describe('metrics', () => {
  const d = derive(dataset());
  it('batting line excludes out-on-bases and counts AB correctly', () => {
    const line = battingLine(d.paRows);
    expect(line.PA).toBe(4);
    expect(line.AB).toBe(3);
    expect(line.H).toBe(1);
    expect(line.BB).toBe(1);
    expect(line.K).toBe(1);
    expect(line.AVG).toBeCloseTo(1 / 3);
    expect(line.OBP).toBeCloseTo(2 / 4);
    expect(line.SLG).toBeCloseTo(2 / 3);
  });
  it('pitch counts', () => {
    const pc = pitchCounts(d.pitchRows);
    expect(pc.pitches).toBe(13);
    expect(pc.swings).toBe(4); // F, S, X, X
    expect(pc.whiffPct).toBeCloseTo(1 / 4);
    expect(pc.strikes).toBe(6);
  });
  it('pitching line credits outs and formats IP', () => {
    const pB = pitchingLine(d.paRows.filter((r) => r.pitcher.id === 'pB'), d.pitchRows.filter((r) => r.pitcher.id === 'pB'));
    expect(pB.outs).toBe(2); // GO + out on bases
    expect(pB.IP).toBe('0.2');
    expect(formatIP(7)).toBe('2.1');
  });
});

describe('filters', () => {
  const d = derive(dataset());
  it('count filter keeps PAs that passed through the count', () => {
    const r = filterPAs(d.paRows, { counts: ['0-2'] }, d, 'batting', 'us');
    expect(r.map((x) => x.pa.id)).toEqual(['pa2']);
  });
  it('runners and outs filter on the situation', () => {
    expect(filterPAs(d.paRows, { runners: ['risp'] }, d, 'batting', 'us').map((x) => x.pa.id)).toEqual(['pa3']);
    expect(filterPitches(d.pitchRows, { outs: [1] }, d, 'batting', 'us')).toHaveLength(4);
  });
  it('score filter is from the batting side', () => {
    // pa3: they lead 2-0 while we bat
    expect(filterPAs(d.paRows, { score: ['behind'] }, d, 'batting', 'us').map((x) => x.pa.id)).toEqual(['pa3']);
  });
  it('season and opponent filters', () => {
    expect(filterPAs(d.paRows, { seasonIds: ['nope'] }, d, 'batting', 'us')).toHaveLength(0);
    expect(filterPAs(d.paRows, { opponentTeamIds: ['them'] }, d, 'batting', 'us').length).toBeGreaterThan(0);
  });
  it('pitcher hand filter', () => {
    expect(filterPitches(d.pitchRows, { pitcherHands: ['L'] }, d, 'batting', 'us')).toHaveLength(10);
  });
});

describe('reports', () => {
  const d = derive(dataset());
  it('results by count', () => {
    const r = resultsByCount(d.paRows);
    expect(r.counts.find((c) => c.key === '0-0')!.line.PA).toBe(4);
    expect(r.counts.find((c) => c.key === '0-2')!.line.K).toBe(1);
  });
  it('pitch mix by count', () => {
    const m = pitchMixByCount(d.pitchRows.filter((r) => r.pitcher.id === 'pA'));
    expect(m.overall.total).toBe(10);
    const first = m.counts.find((c) => c.key === '0-0')!;
    expect(first.n.FB).toBe(3);
    expect(first.pct.FB).toBeCloseTo(1);
  });
  it('mix by situation and strike rate', () => {
    const rows = pitchMixBy(d.pitchRows, 'batterSide');
    expect(rows.map((r) => r.total).reduce((a, b) => a + b, 0)).toBe(13);
    const sr = strikeRate(d.pitchRows, d.paRows);
    expect(sr.firstPitch.pitches).toBe(5);
  });
  it('hitter by pitch type, swing decisions, spray', () => {
    const t = hitterByPitchType(d.pitchRows, d.paRows);
    expect(t.find((x) => x.pitchType === 'CB')!.counts.whiffPct).toBe(1);
    const sd = swingDecisions(d.pitchRows, d.paRows);
    expect(sd.firstPitchSwingPct).toBeCloseTo(1 / 5);
    const sp = sprayChart(d.paRows);
    expect(sp.points).toHaveLength(2);
    expect(sp.mix.counts.line).toBe(1);
  });
  it('game report and line score', () => {
    const ls = lineScore(d, 'g1', { ourRuns: 0, theirRuns: 2 });
    expect(ls.away.teamId).toBe('us');
    expect(ls.home.total).toBe(2);
    const gr = gameReport(d, 'g1');
    expect(gr.sides[0].batters).toHaveLength(2);
    expect(gr.sides[0].opposingPitchers).toHaveLength(2);
  });
});

describe('sample data', () => {
  const ours: Team = { ...base, id: 'ours', name: 'Ours', shortName: 'OUR', isOurs: true };
  const s = generateSampleData(ours);
  const d = derive({ ...s, teams: [ours, ...s.teams] });
  it('is deterministic and sizable', () => {
    expect(generateSampleData(ours).pitches.length).toBe(s.pitches.length);
    expect(s.games.length).toBe(16);
    expect(s.pitches.length).toBeGreaterThan(2500);
  });
  it('every pitch count is valid and PAs end consistently', () => {
    for (const p of s.pitches) {
      expect(p.ballsBefore).toBeLessThanOrEqual(3);
      expect(p.strikesBefore).toBeLessThanOrEqual(2);
    }
    for (const r of d.paRows) {
      const last = r.pitches[r.pitches.length - 1];
      if (r.result === 'BB') expect(last.pitch.result).toBe('B');
      if (r.result === 'K') expect(last.pitch.result).toBe('S');
      if (r.result === 'KL') expect(last.pitch.result).toBe('C');
      if (r.pa.battedBallType) expect(last.pitch.result).toBe('X');
    }
  });
  it('stats look like baseball', () => {
    const line = battingLine(d.paRows);
    expect(line.AVG!).toBeGreaterThan(0.2);
    expect(line.AVG!).toBeLessThan(0.36);
    expect(pitchCounts(d.pitchRows).strikePct!).toBeGreaterThan(0.55);
  });
  it('scouting report covers each opponent', () => {
    for (const t of s.teams) {
      const rep = scoutingReport(d, t.id, {});
      expect(rep.games.length).toBe(4);
      expect(rep.hitters.length).toBeGreaterThan(8);
      expect(rep.pitchers.length).toBeGreaterThan(0);
    }
  });
});
