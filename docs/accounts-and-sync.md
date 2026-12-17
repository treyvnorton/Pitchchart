# Accounts, team access and sync

The app works fully on one device with no account. Signing in adds staff logins, a team that people join by private link, and cloud sync so charts made offline at the field reach every coach's device later.

Backend: [Supabase](https://supabase.com) (Postgres + Auth). Project: `jrpunbtsyzwfjtyshhbn`.

## Set up

1. **Database.** Open the [SQL Editor](https://supabase.com/dashboard/project/jrpunbtsyzwfjtyshhbn/sql/new), paste all of `supabase/migrations/20261217000000_accounts_and_sync.sql`, and press Run. It's safe to run again. (CLI alternative: `npx supabase login`, `npx supabase link --project-ref jrpunbtsyzwfjtyshhbn`, `npx supabase db push --dry-run`, then `npx supabase db push`.)
2. **App.** Copy `.env.example` to `.env.local`. It holds the project URL and the publishable key, which are meant to ship in the app. Never put the secret key or database password in the app.
3. **Logins.** Email sign-in works out of the box (Supabase sends a confirmation link first). Phone sign-in needs an SMS provider such as Twilio under Authentication → Sign In / Providers → Phone. Until then the app tells people to use email.
4. Restart `npx expo start` so the new env values load.

## How people get in

- **Start a team** (Settings → Account): the first coach creates a login and starts the team. They become its admin, and everything on that device (roster, schedule, charts) becomes the team's data.
- **Team link** (Settings → Staff, players & fans): `pitchchart://join/<code>`. Teams can't be searched; the link is the only way in. An admin can reset it, which stops the old link.
- **Join requests:** anyone with the link creates a login (name + email or phone) and asks to join as **staff**, a **player** (picking which player on the roster they are), or a **fan**. Admins approve staff; admins and staff approve players and fans.
- **One login per profile:** each player can be claimed by one login only. Each login has one role on a team.
- **Unlimited staff:** "+ Add staff" always sits under the last staff member and shares the team link.

## Roles

| Role | Chart and edit | See |
| --- | --- | --- |
| Admin | Yes | Everything; manages staff, roles, team link |
| Staff | Yes | Everything; approves players and fans |
| Player | No | Team totals, plus what the access settings allow |
| Fan | No | Team totals, plus what the access settings allow |

**Access settings** (Settings → Account → What players and fans can see), set separately for players and fans:

- Individual player stats: none, only their own (players), or everyone's
- Opponent stats and scouting reports: on/off
- Follow games live on the chart (read-only): on/off

Team totals are always visible. The database refuses any write from a player or fan. Note: individual stat hiding is done by the app's screens; the pitch data itself still syncs to their device so team totals can be computed there.

## Offline sync

- Every write is saved on the device right away and added to an outbox (also saved on the device), so nothing is lost if the app closes with no signal.
- When online, the outbox is pushed, then other devices' changes are pulled from a cursor. Changes arrive live through Supabase Realtime, and every 20 seconds otherwise.
- If two devices edit the same record, the last edit to reach the server wins. A record with a local edit still waiting to go up keeps the local value until it's pushed.
- Deletes are synced as tombstones.
- Sample games (Stats → Load sample games) never leave the device.
- At the field, a login whose session expired keeps charting; changes wait in the outbox until the login refreshes with signal.
- Signing out, leaving the team, or being removed takes the team's data off that device. It stays in the cloud.

## One charter per game

Opening a game's chart claims it for that device. If another device charted it in the last 10 minutes, the chart opens read-only with "<name> is charting this game · you're following live" and a **Take over charting** button. Offline, charting is always allowed. Players and fans always see the chart read-only (if live charts are allowed for them).

## Code map

| Path | What |
| --- | --- |
| `supabase/migrations/` | Tables, row level security, and the functions the app calls |
| `supabase/config.jsonc` | Auth settings (email confirmations on, 8-character passwords, `pitchchart://` redirect) |
| `src/sync/engine.ts` | Outbox, push, pull, cursor (tested in `src/sync/__tests__`) |
| `src/sync/account.ts` | Logins, team link, join requests, approvals, access settings |
| `src/sync/access.ts` | What the signed-in member may see |
| `src/sync/charter.ts` | One charter per game |
| `src/features/account/` | Account, join, members and access screens |
