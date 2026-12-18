# Teams, rosters, seasons and schedule

What this part of the app does, where it lives, and the calls made while
building it (marked **Assumption**) for review.

## Screens

| Where | Route | What the coach does |
| --- | --- | --- |
| First-run setup | `/setup` | Shown on first launch (no seasons, no games): team name, short name, first season and its innings per game. Can be skipped. |
| Games tab | `/(tabs)/index` | Season schedule: record, runs for/against, streak; games grouped as In progress, Upcoming, Needs result, Results. Season chips (All seasons or one). Schedule a game, or Quick start (asks for the opponent first, then starts today's game with each team's last lineup). |
| Schedule / edit game | `/schedule/edit` (`?id=`, `?seasonId=`, `?opponentId=`) | "Who are you playing?": one box searches saved opponents (most recently played first, with players saved and record vs) or types a new name; a typed name that matches a saved team reuses it, so the roster and stats carry over; home/away, date, start time, location, innings (5/6/7/9), season, notes. Delete only while nothing is charted. |
| Game page | `/schedule/[id]` | Matchup and score, date, location, season. Scheduled: Set lineups → Start charting. In progress: Resume charting, End game. Final: Game report, Open chart, Reopen. Both lineups and pitchers. Record vs this opponent. Hand-entered score for games not charted. |
| Pre-game setup | `/schedule/lineup/[id]` | Both batting orders and starting pitchers. Ours from the game's season roster; theirs from the opponent's saved roster, pre-filled from the last game against them. Add a new player on the spot (they stay on that roster). Positions per spot. Up to 12 spots for DH / EH / continuous order. |
| Roster tab | `/(tabs)/roster` | Our players for a season (default: active season) or all seasons. Add players, show inactive, add returning players who aren't on this season's roster. |
| Opponents tab | `/(tabs)/opponents` | Every opponent with player count, record against them, next or last game. |
| Team page | `/team/[id]` | Opponent: record vs, saved roster, games vs them, Schedule game, Scouting report. Our team: all-time record and each season's record. |
| Team form | `/team/edit` | Add opponent, or edit name, short name and notes of any team. |
| Player page | `/player/[id]` | Name, number, team, positions, bats/throws, notes, seasons on roster (with that season's number), games played, then the stats section from the stats work stream. Edit, add to/remove from active season, deactivate. |
| Player form | `/player/edit` | Add or edit a player. Warns about a likely duplicate (same last name, or same number and first initial) and about a number already in use. |
| Season page | `/season/[id]` | Record, games, and roster for one season; make active. |
| Season form | `/season/edit` | Innings per game. New season copies the roster forward from a chosen season (or starts empty); optional dates; make active. |
| Settings tab | `/(tabs)/settings` | Team name, seasons list with the active one marked, pitch types on/off, data counts. |

## Code

- `src/features/teams/actions.ts`: every write for teams, seasons, players, roster entries and scheduled games.
- `src/features/schedule/lineupActions.ts`: saving starting lineups and starting a game.
- `src/features/*/logic.ts`, `lineupLogic.ts`: pure logic (record, streak, schedule grouping, roster rows, carry forward, duplicate matching, last batting order). Tested in `src/features/teams/__tests__/teams.test.ts`.
- `src/features/common/ui.tsx`: the small UI kit these screens share.

## Assumptions to review

1. **Opponent rosters are not split by season.** One saved roster per opponent, reused for every game; players carry one stat history across years. Our roster is split by season (roster entries), as the spec says.
2. **The final score comes from the chart's hand-set scoreboard.** The record counts only games marked Final. A game can also be given a score and marked final without charting (for games you didn't chart).
3. **Dates are typed as YYYY-MM-DD and times as "4:30 PM".** No native date picker yet, to avoid another native dependency; easy to swap in.
4. **Innings per game is a season setting** (asked at first-run setup and on every season, default 7; quick picks 5/6/7/9 or any 1 to 15). New games take their season's value and can be changed per game. Changing a season's innings also updates its games that haven't started and still had the old value. Ending a game early (mercy, rain, darkness) is in the chart's menu.
5. **A new game goes into the season whose dates contain it,** else the active season; the coach can change it.
6. **Empty lineup spots are saved as placeholder players** ("Batter 3", "Pitcher"), the same way Quick start does, so the sheet always has its rows. Placeholders are hidden from rosters.
7. **Starting lineups lock once an at-bat is charted;** after that, changes are substitutions in the chart.
8. **Deleting:** a game can be deleted only while nothing is charted and it isn't final; a player with game data is deactivated instead of deleted; an opponent can be deleted only if no game was scheduled against them; a season only if it has no games.
9. **Our players default to the active season** when added from anywhere except a specific season view.
10. **Pitch types can be turned off in Settings;** the chart work stream decides whether its pop-up honors that.
11. **Not built yet:** backup and CSV export, staff accounts, per-pitcher pitch type subsets.

## Scrimmages

- **+ Add game or scrimmage** opens one form with a Game / Scrimmage slider at the top.
- A scrimmage's second squad is a hidden team (`Team.scrimmageOf` = our team id), shared by every scrimmage and renamable from the form ("Squad B" by default). It never shows up as an opponent, in opponent filters or scouting.
- Both squads pick from our roster; new players and placeholders added for either squad join our roster. A hitter can't be in both batting orders.
- Games are tagged with `Game.gameType = 'scrimmage'`. Every at-bat and pitch counts in the players' stats and in our team totals (both squads). The stats filter bar has a game type dropdown: Games + scrimmages (default), Games only, Scrimmages only.
- **Assumption:** scrimmages never count toward the W-L record or streak, and "Use last game's order" only looks at the same kind of game.

## Bullpens

- The add form's slider has a third option, **Bullpen**: pick one of our pitchers (players listed as P first), date, season, notes. **Start bullpen** opens `/bullpen/[id]`.
- The bullpen chart has one row per pitch type with **Ball** and **Strike** buttons (one tap per pitch), live totals and strike % by type, the last 12 pitches, Undo last, Finish and Reopen. Stored in the `bullpens` and `bullpenPitches` tables (synced like every other table).
- The **bullpen report** is its own report, separate from game and scrimmage stats, since a bullpen has no hitter, count or situation: `/stats/bullpen` for the staff, `/stats/bullpen/[playerId]` for one pitcher. Season filter; pitch mix and strike % by type; strike % per session over time (all pitches or one type); a session table with mix and strike % per type. Reached from the Stats tab (Reports: Bullpen report) and the pitcher's page.
- Bullpens show on the Games tab under "Bullpens" and on the pitcher's page.
