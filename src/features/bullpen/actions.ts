/** Writes for bullpen sessions: start one, record and undo pitches, finish. */
import { create, ensureOurTeam, update } from '@/data/repo';
import { getSettings, getTable, remove, transact } from '@/data/store';
import type { Bullpen, BullpenPitch, Id, PitchTypeCode } from '@/data/types';

export interface BullpenInput {
  pitcherId: Id;
  date: string;
  seasonId?: Id;
  notes?: string;
}

export function startBullpen(input: BullpenInput): Bullpen {
  const us = ensureOurTeam();
  return create('bullpens', {
    teamId: us.id,
    pitcherId: input.pitcherId,
    seasonId: input.seasonId ?? getSettings().activeSeasonId,
    date: input.date,
    status: 'in_progress',
    notes: input.notes?.trim() || undefined,
  });
}

export function updateBullpen(id: Id, input: Partial<BullpenInput>): Bullpen | undefined {
  const patch: Partial<Bullpen> = { ...input };
  if ('notes' in input) patch.notes = input.notes?.trim() || undefined;
  const b = update('bullpens', id, patch);
  // Keep the pitcher copied onto each pitch in step.
  if (b && input.pitcherId) {
    for (const p of pitchesOf(id)) if (p.pitcherId !== b.pitcherId) update('bullpenPitches', p.id, { pitcherId: b.pitcherId });
  }
  return b;
}

/** A session's pitches in the order thrown. */
export function pitchesOf(bullpenId: Id, all: BullpenPitch[] = getTable('bullpenPitches')): BullpenPitch[] {
  return all.filter((p) => p.bullpenId === bullpenId).sort((a, b) => a.number - b.number);
}

export function recordBullpenPitch(bullpen: Bullpen, type: PitchTypeCode, strike: boolean): BullpenPitch {
  const last = pitchesOf(bullpen.id).pop();
  return create('bullpenPitches', {
    bullpenId: bullpen.id,
    pitcherId: bullpen.pitcherId,
    number: (last?.number ?? 0) + 1,
    type,
    strike,
  });
}

/** Remove the last pitch recorded. Returns it, or undefined if there was none. */
export function undoBullpenPitch(bullpenId: Id): BullpenPitch | undefined {
  const last = pitchesOf(bullpenId).pop();
  if (last) remove('bullpenPitches', last.id);
  return last;
}

export function setBullpenStatus(id: Id, status: Bullpen['status']) {
  update('bullpens', id, { status });
}

export function deleteBullpen(id: Id) {
  transact(() => {
    remove('bullpenPitches', pitchesOf(id).map((p) => p.id));
    remove('bullpens', id);
  });
}
