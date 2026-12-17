# In-game pitch chart (phase 1)

What it does today, how to use it, and the calls made where the spec left a question open. Every assumption below is easy to change; tell us which ones are wrong.

## How to chart a game

1. Games tab, **+ New game (quick start)**. This makes a game with placeholder lineups ("Batter 1" … "Batter 9") and placeholder pitchers so charting works before rosters exist. The pre-game setup screen with real lineups comes with the rosters work.
2. The full paper sheet opens for the team batting (top of the 1st: the away team). Tap a square to zoom in on that at-bat.
3. Each square has a pitch strip with a **BALL** row and a **STRIKE** row, one column per pitch. After each pitch, tap the Ball or Strike row in the next column, then pick the pitch type. The type is written in that row, so the row shows whether it was a ball or a strike (strikes also get a small C, S, F or X).
   - Ball: the pitch type pop-up also has **Hit by pitch**. Tap it (it highlights), then the pitch type. Tapping a ball mark you already entered reopens the pop-up so HBP can be added.
   - Strike: after the type, pick **Pitch taken**, **Swing and miss**, **Foul** or **Ball in play**. With two strikes a foul keeps the at-bat going.
   - Ball four ends the at-bat as BB, strike three as K (swinging) or a backwards K (looking).
4. Ball in play: draw a line with a finger from home plate to where the ball went, pick Bunt / Ground ball / Line drive / Fly ball (the line is redrawn dashed, solid or arced), then pick the outcome. Outcomes that fit the batted ball type come first; optional notation (6-3, F8) can be typed.
5. **Other…** holds intentional walk, catcher's interference, dropped third strike, batter's interference and third out on the bases.
6. **Undo** removes the last result, then the line, then the last pitch.
7. When the at-bat is over, **Next batter ↑** or swipe up. Swipe down goes back a batter.
8. Pinch in (or **Full sheet**) to see the whole page. Swipe across to flip to the other team's sheet.
9. Corner scoreboard: runs with − / +, tap a base to put a runner on or off, tap the out dots. Tapping the third out moves to the next half inning, clears outs and bases, and flips the sheet. The ◀ ▶ arrows fix the inning by hand.
10. The **⋯** button in the top-right corner holds **Save and exit**, **End game…** (game over, mercy rule, rain, darkness, time limit, forfeit or other, with an optional note), **Resume charting** for a game already ended, and **Game page**. Charting saves after every tap, so exiting never loses anything.
11. When the last scheduled inning is finished (or the home team leads after the top of the last inning), the app asks **Is the game over?** Pick **Game over** to end it, or **Game continuing** for extra innings. The number of innings comes from the game, which defaults to the season's innings per game.
12. Tap the **Pitching** box to change pitchers (or fix the current pitcher's name and number). Tap a batter's name to rename them or bring in a substitute; SUB is marked and the old name is crossed out on the row.

Every pitch saves the count before it, its type and result, the pitcher shown at that moment, the batter, lineup spot, and a copy of the scoreboard (inning, half, outs, runners, runs).

## Assumptions to review

1. **Swipe down = previous batter.** The spec lists this as an open question; it seemed harmless and useful, so it's on.
2. **6th time through the order** goes to a second page of the sheet (at-bats 6–10). Page buttons appear in the top bar when needed.
3. **No pitch location or velocity yet.** The data model has optional fields for both; the chart only records type and result, as on paper.
4. **Pitch type list** is the paper's FB, 2S, CT, CB, SL, CH, SP, KN, OT for every pitcher. Per-pitcher subsets are not built.
5. **Swiping across only changes which sheet you're looking at.** It does not change the inning. The inning changes on the third out or with the ◀ ▶ arrows.
6. **Tapping the current out dot steps it back one** (2 outs, tap dot 2 → 1 out), so a mis-tap is easy to fix.
7. **Third out on the bases**: the square closes as "3rd out", and that same batter gets a fresh square in the next column for the next inning.
8. **Dropped third strike (batter reaches)** is recorded as its own result (K-WP); stats can count it as a strikeout for the pitcher.
9. **Retapping a ball to add Hit by pitch only works on the last pitch of the at-bat** (an earlier ball can't have been an HBP). Any pitch's type can be changed by tapping it in the strip.
10. **Phones open zoomed in** on the current at-bat; tablets open on the full sheet.
11. **The header's PITCHER line and inning table** show the pitcher currently on the mound for that sheet, as the spec says the totals follow a pitching change.
12. **Hit by pitch doesn't change the count**: an HBP on 3-2 shows COUNT 3-2.
13. **Shaded bases** in a square show who was on base when the at-bat began (from the paper legend).
14. **Ending a game** keeps everything and can be undone with Resume charting. A FINAL banner shows on the chart; edits still save. The "Is the game over?" question only comes from tapping the third out, not from the inning arrows.
15. **Storage**: everything saves on the device after every tap (AsyncStorage). No accounts or sync yet.

## Not built yet

- Pre-game setup with real lineups and starting pitchers (rosters work stream).
- Game summary screen.
- Read-only follow-along on other devices, sync and accounts.
