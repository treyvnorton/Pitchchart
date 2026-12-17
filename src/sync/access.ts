/**
 * What the signed-in member may see, from the team's access settings.
 *
 * Admins and staff (and anyone using the app without an account) see
 * everything. Players and fans always see team totals; staff choose
 * separately for each group whether they also see individual player stats
 * (none, only their own for players, or everyone's), opponent scouting, and
 * live game charts.
 *
 * This shapes what the app shows. Players and fans can never change data:
 * the database refuses their writes.
 */
import { useCallback, useMemo } from 'react';

import { getRecord, useTable } from '@/data/store';
import type { Id } from '@/data/types';
import { canEditRole, DEFAULT_ACCESS, useAccount, type AudienceAccess, type Role } from './account';

export interface Access {
  role?: Role;
  /** Admin, staff, or no account: can chart and edit. */
  editor: boolean;
  /** Opponent stats and scouting reports. */
  scouting: boolean;
  /** Open game charts (read-only for players and fans). */
  live: boolean;
  /** Individual stats for this player (team totals are always allowed). */
  canSeePlayer: (playerId: Id | undefined) => boolean;
  /** Short reason shown where something is hidden. */
  hiddenNote: string;
}

export function useAccess(): Access {
  const { team } = useAccount();
  const teams = useTable('teams');
  const role = team?.role;
  const editor = canEditRole(role);
  const rules: AudienceAccess | undefined = editor
    ? undefined
    : role === 'player'
      ? { ...DEFAULT_ACCESS.players, ...team?.access?.players }
      : { ...DEFAULT_ACCESS.fans, ...team?.access?.fans };
  const ourTeamIds = useMemo(() => new Set(teams.filter((t) => t.isOurs).map((t) => t.id)), [teams]);

  const canSeePlayer = useCallback(
    (playerId: Id | undefined) => {
      if (!rules) return true;
      if (!playerId) return true;
      const p = getRecord('players', playerId);
      if (p && !ourTeamIds.has(p.teamId)) return rules.scouting;
      if (rules.individual === 'all') return true;
      if (rules.individual === 'self') return role === 'player' && playerId === team?.playerId;
      return false;
    },
    [rules, role, team?.playerId, ourTeamIds],
  );

  return {
    role,
    editor,
    scouting: rules ? rules.scouting : true,
    live: rules ? rules.live : true,
    canSeePlayer,
    hiddenNote: 'Your coaches have hidden this for your account.',
  };
}
