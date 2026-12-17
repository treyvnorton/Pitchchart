# Stat reports

Every report is computed from stored pitches and plate appearances (the pitch is the atom), so nothing is entered twice and new reports need no new data.

## Where things are

| Piece | Path |
| --- | --- |
| Stats engine (pure TypeScript, tested) | `src/stats/` (`derive.ts`, `filters.ts`, `metrics.ts`, `reports.ts`) |
| Report screens and components | `src/features/stats/` |
| Stats tab (our team) | `src/app/(tabs)/stats.tsx` |
| Team stats (ours or an opponent) | `/stats/team/[id]` |
| Player stats | `/stats/player/[id]`, and `PlayerStatsSection` embedded on the full player page `/player/[id]` |
| Game report | `/stats/game/[id]` |
| Scouting report | `/stats/scouting/[id]` (opponent team id) |
| Sample games | `src/features/stats/sampleData.ts`, loaded from a button at the bottom of the Stats tab |

## Reports

- **Filters on every report:** season (all seasons by default, or one or several), opponent, count (any of the 12) and count group, pitch type, runners, outs, score, batter and pitcher handedness, lineup spot, times through the order, inning.
- **Hitters:** overview, results by count, by pitch type (swing, whiff, foul, in-play rates and results), swing decisions (by count, first pitch, two-strike approach), spray chart, situational (RISP, outs, handedness, score, lineup spot).
- **Pitchers:** overview, pitch mix by count (all 12 counts), pitch mix by situation (runners, outs, lineup spot, batter hand, times through, inning, score), strike rate (first pitch, by type, 0-2 and 3-0 outcomes, winning the 1-1), pitch results by type, workload (by game and by inning), results allowed (by count, by pitch type, batted ball mix by type, spray chart).
- **Team:** GameChanger-style batting and pitching tables by player with a team row, plus every hitter and pitcher report at team level, and a games list.
- **Game:** line score, pitch counts per pitcher, batting lines, and every at-bat with its pitch sequence.
- **Scouting:** per opponent, each hitter's line, whiff by pitch type and plain-language notes; each pitcher's line and pitch mix by count.

## Assumptions to review

1. **Results by count** count a plate appearance in every count it passed through (GameChanger and most scouting tools do this), so the 0-0 row is every PA. A PA "passed through" a count when a pitch was thrown in it.
2. **Count groups** (ahead, behind) are named from the hitter's side on hitter reports and relabeled from the pitcher's side on pitcher reports.
3. **Situation filters** (runners, outs, score) use the scoreboard copy on each pitch for pitch-level stats, and the copy on the PA's last pitch for PA-level stats like AVG with RISP.
4. **Pitch-type filter on PA stats** keeps PAs that ended on that pitch type.
5. **Times through the order** is the Nth plate appearance from a lineup spot in the game; a "third out on the bases" square does not count.
6. **Credit on a mid at-bat pitching change** follows the spec: each pitch to whoever threw it, the result to whoever finished the PA.
7. **Innings pitched** come from outs on charted results (DP = 2, out on the bases = 1). Caught stealing and pickoffs aren't charted, so they don't add innings.
8. **Chase rate** needs pitch location, which is still an open question. Until then, swing rate when behind (0-1, 0-2, 1-2) stands in for it.
9. **Whiff%** is per swing; called strike, foul and in-play rates are per pitch. CSW% is called plus swinging strikes per pitch.
10. **Line score** runs per inning come from the scoreboard copied on each pitch; the R column also respects the final corner scoreboard, so walk-off runs scored after the last pitch still count.
11. **Unknown handedness** is treated as right-handed until it's set on the roster. Switch hitters bat opposite the pitcher.
12. **Small samples** fade in tables (under 5 PA or 6 pitches), and scouting notes only appear with 6 or more pitches or PAs behind them.
13. **Sample data** is clearly labeled: two seasons marked "(sample)", four made-up opponents, and every sample record's id starts with `sample-` so "Remove sample data" takes out only those.
