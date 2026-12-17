/**
 * Where the team's cloud database lives. Set these in a `.env` file at the
 * project root (see .env.example and docs/accounts-and-sync.md):
 *
 *   EXPO_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
 *   EXPO_PUBLIC_SUPABASE_KEY=<publishable key>
 *
 * The publishable key is meant to ship inside the app; the database's row
 * level security decides what each login can see. Without these the app runs
 * on this device only, as before.
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

export const cloudConfigured = !!(SUPABASE_URL && SUPABASE_KEY);

/** Prefix of a team link. Opening it lands on the join screen. */
export const JOIN_LINK_PREFIX = 'pitchchart://join/';
