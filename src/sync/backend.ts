/** SyncBackend on Supabase: the `records` table plus live change events. */
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Cursor, PullRow, PushRow, SyncBackend } from './engine';

export function supabaseBackend(sb: SupabaseClient, clubId: string): SyncBackend {
  return {
    async push(rows: PushRow[]) {
      const { error } = await sb.from('records').upsert(
        rows.map((r) => ({ club_id: clubId, tbl: r.tbl, id: r.id, data: r.data, deleted: r.deleted })),
        { onConflict: 'club_id,tbl,id' },
      );
      if (error) throw new Error(error.message);
    },
    async pull(after: Cursor | null, limit: number, backSeconds = 0) {
      const { data, error } = await sb.rpc('pull_records', {
        p_club: clubId,
        p_since: after?.since ?? null,
        p_after_tbl: after?.tbl ?? null,
        p_after_id: after?.id ?? null,
        p_limit: limit,
        p_back_seconds: backSeconds,
      });
      if (error) throw new Error(error.message);
      return (data ?? []) as PullRow[];
    },
    subscribe(onChange: () => void) {
      const channel = sb
        .channel(`records:${clubId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: `club_id=eq.${clubId}` }, () =>
          onChange(),
        )
        .subscribe();
      return () => {
        void sb.removeChannel(channel);
      };
    },
  };
}
