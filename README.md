# Pitch Chart

A cross-platform (iPhone, iPad, Android, web) pitch-charting and pitch-level stats app for one team's coaching staff. Built with Expo (SDK 58) and React Native. The feature spec is the source of truth; when app structure isn't settled there, follow GameChanger.

## Run it

```bash
npm install
npx expo start          # then press i (iOS), a (Android) or w (web)
npm test                # unit tests (jest-expo)
npm run typecheck       # TypeScript
```

To turn on logins and cloud sync, copy `.env.example` to `.env.local` and set up the database once. See [docs/accounts-and-sync.md](docs/accounts-and-sync.md). Without it the app runs on the device only.

## Layout

| Path | What lives there |
| --- | --- |
| `src/app/` | Routes (expo-router). `(tabs)/` holds the five main areas: Games (`index`), Roster, Opponents, Stats, Settings. `game/[id]` is the full-screen in-game chart. |
| `src/data/types.ts` | The shared data model: Team, Season, Player, RosterEntry, Game, Scoreboard, LineupSlot, PitchingAppearance, PlateAppearance, Pitch, PitchType. |
| `src/data/store.ts` | Normalized in-memory store with React hooks (`useTable`, `useRecord`, `useSettings`), saved to device storage after every change (offline first) and synced through `src/sync/` when signed in. |
| `src/data/repo.ts` | Record helpers: `create`, `update`, `newId`, `ensureOurTeam`, lineup and scoreboard helpers. |
| `src/data/pitchTypes.ts` | Pitch type list and the code/label tables for pitch results, PA results and batted-ball types. |
| `src/sync/` | Logins, team membership, access rules and offline-first cloud sync (Supabase). See docs/accounts-and-sync.md. |
| `supabase/` | Database migrations and Supabase settings. |
| `src/features/<area>/` | Feature code (components, logic) for each area. `features/game/` is the in-game chart. |

## Data model rules

- The pitch is the atom. Each pitch stores the count before it, its type and result, the pitcher on the indicator, and a copy of the scoreboard (inning, half, outs, runners, runs) at that moment.
- The scoreboard is set by hand and never derived from results. Earlier squares are never changed by later plays.
- Our team and opponents are both `Team` records (`isOurs` marks ours). A player is one record per team across all seasons; each season adds a `RosterEntry`.
- Pitch results: `B` ball, `C` called strike, `S` swinging strike, `F` foul, `X` in play, `HB` hit by pitch.
- PA results: `K`, `KL` (looking), `K_DROP`, `BB`, `IBB`, `HBP`, `1B`, `2B`, `3B`, `HR`, `GO`, `LO`, `FO`, `PO`, `SAC`, `SF`, `DP`, `E`, `FC`, `CI`, `BI`, `OUT_ON_BASES`.
- Batted ball types: `bunt`, `ground`, `line`, `fly`. Hit location is a point with home plate at (0,0) and the fence at radius 1.
