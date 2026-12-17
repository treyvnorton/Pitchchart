import { DEFAULT_PITCH_TYPES } from '@/data/pitchTypes';
import type { PitchTypeCode } from '@/data/types';

export const PITCH_TYPE_LABEL = Object.fromEntries(DEFAULT_PITCH_TYPES.map((p) => [p.code, p.name])) as Record<
  PitchTypeCode,
  string
>;
