/**
 * The in-game pitch chart. Shows the paper sheet for the team at bat; tap a
 * square to zoom in on that at-bat, swipe up for the next batter, pinch in to
 * see the whole sheet again, swipe across to flip to the other team's sheet.
 */
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Dimensions,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PanResponderGestureState,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Paper } from '@/constants/theme';
import { battingTeamId as battingTeamFor, create, getScoreboard, rosterTeamId, update } from '@/data/repo';
import { flush, getRecord, getTable, useRecord, useSettings, useTable } from '@/data/store';
import type { FieldPoint, GameEndReason, Id, PAResult, Pitch, PitchTypeCode, Player } from '@/data/types';
import {
  advanceHalfInning,
  changePitcher,
  changeRuns,
  editPitch,
  END_REASON_LABELS,
  endGame,
  regulationComplete,
  resumeGame,
  shouldAskGameOver,
  nextSquare,
  pitchesOf,
  prevSquare,
  previousHalfInning,
  recordPitch,
  setBattedBall,
  setOtherOutcome,
  setOutcome,
  substitute,
  tapOut,
  toggleBase,
  undoLast,
  upNextSquare,
  type SquareKey,
} from './engine';
import {
  BattedBallTypePopup,
  ChoiceButton,
  OtherPopup,
  OutcomePopup,
  PitchTypePopup,
  PlayerForm,
  PlayerPickerPopup,
  Popup,
  StrikeResultPopup,
  type NewPlayerInput,
} from './popups';
import { HitterSprayPopup } from './HitterSprayPopup';
import { PitcherIndicator, ScoreboardCorner } from './Scoreboard';
import { labelAt, SHEET_H, SHEET_W, squareAt } from './sheet/geometry';
import { PaperSheet } from './sheet/PaperSheet';
import { EMPTY_SQUARE, squareId, useSheetView } from './sheetView';
import { ZoomedSquare } from './ZoomedSquare';
import { useAccess } from '@/sync/access';
import { useCharter } from '@/sync/charter';

type PopupState =
  | { kind: 'pitchType'; pitchKind: 'ball' | 'strike' }
  | { kind: 'strikeResult'; type: PitchTypeCode }
  | { kind: 'editPitch'; pitch: Pitch }
  | { kind: 'bbType' }
  | { kind: 'outcome' }
  | { kind: 'other' }
  | { kind: 'pitcher' }
  | { kind: 'batter'; spot: number }
  | { kind: 'menu' }
  | { kind: 'endGame' }
  | { kind: 'gameOver' }
  | { kind: 'spray' };

const tick = () => {
  if (Platform.OS !== 'web') void Haptics.selectionAsync();
};

const AB_PER_PAGE = 5;

export function GameChartScreen({ gameId }: { gameId: string }) {
  const game = useRecord('games', gameId);
  const settings = useSettings();
  const sb = settings.scoreboards[gameId] ?? getScoreboard(gameId);

  const [viewTeamId, setViewTeamId] = useState<Id | undefined>(() => (game ? battingTeamFor(game, sb.half) : undefined));
  const [focus, setFocus] = useState<SquareKey | undefined>(() =>
    game ? upNextSquare(game.id, battingTeamFor(game, sb.half)) : undefined,
  );
  // On a phone the charter works mostly zoomed into one square (spec: Platform).
  const [mode, setMode] = useState<'sheet' | 'zoom'>(() => (Dimensions.get('window').width < 600 ? 'zoom' : 'sheet'));
  const [sheetPage, setSheetPage] = useState(0);
  const [popup, setPopup] = useState<PopupState | undefined>();
  const [pendingLine, setPendingLine] = useState<FieldPoint | undefined>();
  const [drawingLine, setDrawingLine] = useState<FieldPoint | undefined>();
  const [toast, setToast] = useState<string | undefined>();
  const [area, setArea] = useState({ w: 0, h: 0, x: 0, y: 0 });
  const areaRef = useRef<ComponentRef<typeof View>>(null);

  const { width: winWidth } = useWindowDimensions();
  const narrow = winWidth < 600;
  const view = useSheetView(game, viewTeamId);
  const ourTeam = useRecord('teams', game?.teamId);
  const theirTeam = useRecord('teams', game?.opponentId);

  // One charter per game: another device charting, or a player/fan, means read-only.
  const charter = useCharter(game?.id);
  const access = useAccess();
  const readOnly = charter.mode !== 'charting';
  const [following, setFollowing] = useState(true);
  const allPitches = useTable('pitches');
  const gamePitchCount = useMemo(() => allPitches.filter((p) => p.gameId === gameId).length, [allPitches, gameId]);

  const showToast = useCallback((s: string) => {
    setToast(s);
    setTimeout(() => setToast((t) => (t === s ? undefined : t)), 1800);
  }, []);

  // ---------------------------------------------------------------- navigation
  const flipTo = useCallback(
    (teamId: Id) => {
      if (!game) return;
      setViewTeamId(teamId);
      const f = upNextSquare(game.id, teamId);
      setFocus(f);
      setSheetPage(Math.floor((f.column - 1) / AB_PER_PAGE));
      setPendingLine(undefined);
    },
    [game],
  );
  const flip = useCallback(() => {
    if (!game || !viewTeamId) return;
    flipTo(viewTeamId === game.teamId ? game.opponentId : game.teamId);
    setFollowing(false);
    tick();
  }, [game, viewTeamId, flipTo]);

  const goNext = useCallback(() => {
    if (!game || !focus) return;
    const n = nextSquare(game.id, focus);
    setFollowing(false);
    setFocus(n);
    setSheetPage(Math.floor((n.column - 1) / AB_PER_PAGE));
    setPendingLine(undefined);
    tick();
  }, [game, focus]);
  const goPrev = useCallback(() => {
    if (!focus) return;
    const p = prevSquare(focus);
    setFollowing(false);
    setFocus(p);
    setSheetPage(Math.floor((p.column - 1) / AB_PER_PAGE));
    setPendingLine(undefined);
    tick();
  }, [focus]);
  const zoomOut = useCallback(() => {
    setMode('sheet');
    if (focus) setSheetPage(Math.floor((focus.column - 1) / AB_PER_PAGE));
  }, [focus]);

  // Following live: stay on the batting team's sheet and the batter up.
  useEffect(() => {
    if (!readOnly || !following || !game) return;
    const batting = battingTeamFor(game, sb.half);
    setViewTeamId(batting);
    const f = upNextSquare(game.id, batting);
    setFocus(f);
    setSheetPage(Math.floor((f.column - 1) / AB_PER_PAGE));
  }, [readOnly, following, game, sb.half, sb.inning, gamePitchCount]);

  // ---------------------------------------------------------------- sheet hit-testing
  const sheetPoint = (pageX: number, pageY: number) => {
    const k = Math.min(area.w / SHEET_W, area.h / SHEET_H);
    const ox = area.x + (area.w - SHEET_W * k) / 2;
    const oy = area.y + (area.h - SHEET_H * k) / 2;
    return { x: (pageX - ox) / k, y: (pageY - oy) / k };
  };
  const onSheetTap = (pageX: number, pageY: number) => {
    if (!viewTeamId) return;
    const p = sheetPoint(pageX, pageY);
    const sq = squareAt(p.x, p.y);
    if (sq) {
      const key = { battingTeamId: viewTeamId, spot: sq.spot, column: sheetPage * AB_PER_PAGE + sq.columnOnPage };
      setFocus(key);
      setFollowing(false);
      setMode('zoom');
      setPendingLine(undefined);
      tick();
      return;
    }
    const spot = labelAt(p.x, p.y);
    if (spot && !readOnly) setPopup({ kind: 'batter', spot });
  };

  // ---------------------------------------------------------------- gestures
  const gesture = useRef({ pinchStart: 0, pinched: false, multi: false });
  const handlers = useRef({
    mode,
    drawing: false,
    onSheetTap,
    flip,
    goNext,
    goPrev,
    zoomOut,
  });
  handlers.current = { mode, drawing: !!drawingLine, onSheetTap, flip, goNext, goPrev, zoomOut };

  const pan = useMemo(() => {
    const dist = (e: GestureResponderEvent) => {
      const t = e.nativeEvent.touches;
      if (!t || t.length < 2) return 0;
      return Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
    };
    const end = (e: GestureResponderEvent, g: PanResponderGestureState) => {
      const h = handlers.current;
      const st = gesture.current;
      if (st.pinched || st.multi) return;
      const { dx, dy } = g;
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      if (ax < 10 && ay < 10) {
        if (h.mode === 'sheet') h.onSheetTap(e.nativeEvent.pageX, e.nativeEvent.pageY);
        return;
      }
      if (ax > 70 && ax > ay * 1.4) {
        h.flip();
        return;
      }
      if (h.mode === 'zoom' && ay > 60 && ay > ax * 1.4) {
        if (dy < 0) h.goNext();
        else h.goPrev();
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => handlers.current.mode === 'sheet',
      onMoveShouldSetPanResponder: (e, g) =>
        !handlers.current.drawing &&
        ((e.nativeEvent.touches?.length ?? 0) >= 2 || Math.abs(g.dx) > 18 || Math.abs(g.dy) > 18),
      onPanResponderGrant: (e) => {
        gesture.current = { pinchStart: dist(e), pinched: false, multi: (e.nativeEvent.touches?.length ?? 0) >= 2 };
      },
      onPanResponderMove: (e) => {
        const st = gesture.current;
        const d = dist(e);
        if (d > 0) {
          st.multi = true;
          if (!st.pinchStart) st.pinchStart = d;
          else if (!st.pinched && handlers.current.mode === 'zoom' && d < st.pinchStart * 0.72) {
            st.pinched = true;
            handlers.current.zoomOut();
          }
        }
      },
      onPanResponderRelease: end,
      onPanResponderTerminationRequest: () => true,
    });
  }, []);

  if (charter.mode === 'viewing' && !access.live) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={{ marginBottom: 12, textAlign: 'center', paddingHorizontal: 24 }}>Live charts are hidden. {access.hiddenNote}</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.link}>Back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (!game || !view || !focus || !viewTeamId) {
    return (
      <SafeAreaView style={styles.center}>
        <Text>Game not found.</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.link}>Back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const sq = view.squares.get(squareId(focus.spot, focus.column)) ?? EMPTY_SQUARE;
  const row = view.rows[focus.spot - 1];
  // This batter's earlier at-bats in the game (any column before this one).
  const priors = [...view.squares.values()]
    .filter((x) => x.pa && x.pa.batterId === row.player?.id && x.pa.column < focus.column)
    .sort((a, b) => a.pa!.column - b.pa!.column);
  const fieldingTeamId = view.fieldingTeamId;
  const ourAtBat = viewTeamId === game.teamId;
  const maxPage = Math.max(0, Math.floor((Math.max(view.maxColumn, focus.column) - 1) / AB_PER_PAGE));
  const pitchTypes = settings.pitchTypes;

  // ---------------------------------------------------------------- actions
  const record = (type: PitchTypeCode, result: Pitch['result']) => {
    const p = recordPitch(game, focus, { type, result });
    if (p) tick();
  };
  const onRuns = (side: 'ours' | 'theirs', d: number) => changeRuns(game.id, side, d);
  const onOut = (n: 1 | 2 | 3) => {
    const ended = tapOut(game.id, n);
    tick();
    if (ended) {
      const next = getScoreboard(game.id);
      flipTo(battingTeamFor(game, next.half));
      if (game.status !== 'final' && shouldAskGameOver(game, next)) setPopup({ kind: 'gameOver' });
      else showToast(`Three outs · ${next.half === 'top' ? 'Top' : 'Bottom'} ${next.inning}`);
    }
  };
  const saveAndExit = () => {
    setPopup(undefined);
    void flush().finally(() => {
      if (router.canGoBack()) router.back();
      else router.replace(`/schedule/${game.id}`);
    });
  };
  const onInning = (dir: 1 | -1) => {
    const next = dir > 0 ? advanceHalfInning(game.id) : previousHalfInning(game.id);
    flipTo(battingTeamFor(game, next.half));
  };

  // In a scrimmage both squads pick from our roster, and new players join it.
  const teamPlayers = (teamId: Id): Player[] =>
    getTable('players')
      .filter((p) => p.teamId === rosterTeamId(game, teamId) && p.active)
      .sort((a, b) => (a.lastName || a.firstName).localeCompare(b.lastName || b.firstName));

  const addPlayer = (teamId: Id, input: NewPlayerInput, pitcher: boolean): Player =>
    create('players', {
      teamId: rosterTeamId(game, teamId),
      firstName: input.firstName,
      lastName: input.lastName,
      number: input.number,
      bats: input.bats,
      throws: input.throws,
      positions: pitcher ? ['P'] : [],
      active: true,
    });

  // ---------------------------------------------------------------- render
  const zoomW = area.w;
  const zoomH = area.h;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.topBar}>
        <View style={[styles.topBarItems, narrow && { gap: 6 }]}>
          <Pressable onPress={flip} style={styles.sheetTitle} accessibilityLabel="Flip sheet" testID="flip-sheet">
            <Text style={styles.sheetKicker}>{ourAtBat ? 'OFFENSE · OUR HITTERS' : 'DEFENSE · THEIR HITTERS'}</Text>
            <Text style={[styles.sheetName, narrow && { fontSize: 15 }]} numberOfLines={1}>
              {view.battingTeam?.name ?? ''} batting ⇄
            </Text>
          </Pressable>
          {mode === 'zoom' ? (
            <Pressable onPress={zoomOut} style={[styles.topBtn, narrow && styles.topBtnNarrow]} testID="zoom-out">
              <Text style={styles.topBtnText}>Full sheet</Text>
            </Pressable>
          ) : maxPage > 0 ? (
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {Array.from({ length: maxPage + 1 }, (_, i) => (
                <Pressable key={i} onPress={() => setSheetPage(i)} style={[styles.topBtn, sheetPage === i && styles.topBtnOn]}>
                  <Text style={[styles.topBtnText, sheetPage === i && { color: '#fff' }]}>p{i + 1}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {/* On phones the pitcher and scoreboard wrap onto their own row. */}
          {narrow ? <View style={{ flexBasis: '100%', height: 0 }} /> : <View style={{ flex: 1 }} />}
          <PitcherIndicator
            compact={narrow}
            pitcher={view.pitcher}
            pitches={view.pitcherTotal.pitches}
            onPress={() => !readOnly && setPopup({ kind: 'pitcher' })}
          />
          <View pointerEvents={readOnly ? 'none' : 'auto'}>
          <ScoreboardCorner
            compact={narrow}
            sb={sb}
            ourName={ourTeam?.shortName || ourTeam?.name || 'Us'}
            theirName={theirTeam?.shortName || theirTeam?.name || 'Them'}
            onRuns={onRuns}
            onOut={onOut}
            onBase={(b) => toggleBase(game.id, b)}
            onInning={onInning}
          />
          </View>
        </View>
        {/* Game menu: plain dots tucked in the top-right corner. */}
        <Pressable
          onPress={() => setPopup({ kind: 'menu' })}
          style={({ pressed }) => [styles.dotsBtn, narrow && styles.dotsBtnCorner, pressed && { backgroundColor: 'rgba(0,0,0,0.08)' }]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Game menu"
          testID="game-menu">
          <Text style={styles.dotsText}>•••</Text>
        </Pressable>
      </View>
      {game.status === 'final' ? (
        <View style={styles.finalBanner}>
          <Text style={styles.finalText}>
            FINAL{game.endReason && game.endReason !== 'complete' ? ` · ${END_REASON_LABELS[game.endReason]}` : ''}
            {game.endedInning ? ` · ended ${game.endedHalf === 'bottom' ? 'bottom' : 'top'} ${game.endedInning}` : ''} · edits still save
          </Text>
        </View>
      ) : null}

      {readOnly ? (
        <View style={styles.followBanner}>
          <Text style={styles.followText} numberOfLines={2}>
            {charter.mode === 'following' ? `${charter.holderName} is charting this game · you’re following live` : 'View only · updates live'}
          </Text>
          {!following ? (
            <Pressable onPress={() => setFollowing(true)} style={styles.followBtn}>
              <Text style={styles.followBtnText}>Jump to live</Text>
            </Pressable>
          ) : null}
          {charter.mode === 'following' ? (
            <Pressable onPress={() => void charter.takeOver()} style={styles.followBtn} testID="take-over">
              <Text style={styles.followBtnText}>Take over charting</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View
        ref={areaRef}
        style={styles.area}
        onLayout={(e: LayoutChangeEvent) => {
          const { width, height } = e.nativeEvent.layout;
          areaRef.current?.measureInWindow((x, y) => setArea({ w: width, h: height, x, y }));
          setArea((a) => ({ ...a, w: width, h: height }));
        }}
        {...pan.panHandlers}>
        {area.w > 0 ? (
          mode === 'sheet' ? (
            <PaperSheet view={view} page={sheetPage} width={area.w} height={area.h} focus={focus} />
          ) : (
            <ZoomedSquare
              width={zoomW}
              height={zoomH}
              row={row}
              column={focus.column}
              sq={sq}
              priors={priors}
              currentPitcherId={view.pitcher?.id}
              onSpray={() => setPopup({ kind: 'spray' })}
              pendingLine={drawingLine ?? pendingLine}
              readOnly={readOnly}
              onBallBox={() => !readOnly && setPopup({ kind: 'pitchType', pitchKind: 'ball' })}
              onStrikeBox={() => !readOnly && setPopup({ kind: 'pitchType', pitchKind: 'strike' })}
              onPitchPress={(p) => !readOnly && setPopup({ kind: 'editPitch', pitch: p })}
              onBatterPress={() => !readOnly && setPopup({ kind: 'batter', spot: focus.spot })}
              onLineDrawing={setDrawingLine}
              onLineDrawn={(p) => {
                setDrawingLine(undefined);
                setPendingLine(p);
                setPopup({ kind: 'bbType' });
              }}
              onResultPress={() => {
                const pa = sq.pa;
                if (readOnly) return;
                if (!pa) return;
                if (sq.awaitingInPlay && pa.hitLocation) setPopup({ kind: 'outcome' });
                else if (pa.result && pa.battedBallType) setPopup({ kind: 'outcome' });
              }}
              onOther={() => setPopup({ kind: 'other' })}
              onUndo={() => {
                const what = undoLast(game, focus);
                setPendingLine(undefined);
                if (what) showToast(`Undid last ${what}`);
              }}
              onNext={goNext}
            />
          )
        ) : null}
        {mode === 'sheet' ? (
          <View style={styles.hint} pointerEvents="none">
            <Text style={styles.hintText}>{readOnly ? 'Tap a square to zoom in' : 'Tap a square to chart it'} · swipe across to flip sheets</Text>
          </View>
        ) : null}
        {toast ? (
          <View style={styles.toast} pointerEvents="none">
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}
      </View>

      {/* ------------------------------------------------------------ pop-ups */}
      {popup?.kind === 'pitchType' ? (
        <PitchTypePopup
          kind={popup.pitchKind}
          pitchTypes={pitchTypes}
          canHbp={popup.pitchKind === 'ball'}
          onClose={() => setPopup(undefined)}
          onPick={(type, hbp) => {
            if (popup.pitchKind === 'ball') {
              record(type, hbp ? 'HB' : 'B');
              setPopup(undefined);
            } else {
              setPopup({ kind: 'strikeResult', type });
            }
          }}
        />
      ) : null}
      {popup?.kind === 'strikeResult' ? (
        <StrikeResultPopup
          pitchType={popup.type}
          strikes={sq.count.strikes}
          onClose={() => setPopup(undefined)}
          onPick={(r) => {
            record(popup.type, r);
            setPopup(undefined);
          }}
        />
      ) : null}
      {popup?.kind === 'editPitch'
        ? (() => {
            const p = getRecord('pitches', popup.pitch.id) ?? popup.pitch;
            const list = pitchesOf(p.plateAppearanceId);
            const isLast = list[list.length - 1]?.id === p.id;
            const isBall = p.result === 'B' || p.result === 'HB';
            return (
              <PitchTypePopup
                kind={isBall ? 'ball' : 'strike'}
                pitchTypes={pitchTypes}
                current={p.type}
                currentHbp={p.result === 'HB'}
                canHbp={isBall && isLast}
                onClose={() => setPopup(undefined)}
                onPick={(type, hbp) => {
                  editPitch(game, p.id, { type, hbp: isBall && isLast ? hbp : undefined });
                  setPopup(undefined);
                }}
              />
            );
          })()
        : null}
      {popup?.kind === 'bbType' ? (
        <BattedBallTypePopup
          onClose={() => {
            setPendingLine(undefined);
            setPopup(undefined);
          }}
          onPick={(t) => {
            if (sq.pa && pendingLine) setBattedBall(sq.pa.id, t, pendingLine);
            setPendingLine(undefined);
            setPopup({ kind: 'outcome' });
          }}
        />
      ) : null}
      {popup?.kind === 'outcome' && sq.pa ? (
        <OutcomePopup
          battedBallType={sq.pa.battedBallType}
          initialNotation={sq.pa.notation}
          onClose={() => setPopup(undefined)}
          onPick={(r, notation) => {
            setOutcome(game, sq.pa!.id, r, notation);
            setPopup(undefined);
            tick();
          }}
        />
      ) : null}
      {popup?.kind === 'other' ? (
        <OtherPopup
          onClose={() => setPopup(undefined)}
          onPick={(r: PAResult) => {
            setOtherOutcome(game, focus, r);
            setPopup(undefined);
            tick();
          }}
        />
      ) : null}
      {popup?.kind === 'pitcher' ? (
        <PlayerPickerPopup
          title={`Pitching change: ${view.fieldingTeam?.name ?? ''}`}
          subtitle="Every pitch from now on is credited to the pitcher you pick."
          mode="pitcher"
          players={teamPlayers(fieldingTeamId).sort((a, b) => Number(b.positions.includes('P')) - Number(a.positions.includes('P')))}
          currentId={view.pitcher?.id}
          onClose={() => setPopup(undefined)}
          onPick={(p) => {
            changePitcher(game.id, fieldingTeamId, p.id);
            setPopup(undefined);
            showToast(`Now pitching: ${p.number ? `#${p.number} ` : ''}${p.lastName || p.firstName}`);
          }}
          onAdd={(input) => {
            const p = addPlayer(fieldingTeamId, input, true);
            changePitcher(game.id, fieldingTeamId, p.id);
            setPopup(undefined);
          }}
          extra={
            view.pitcher ? (
              <EditPlayerSection player={view.pitcher} mode="pitcher" onSaved={() => setPopup(undefined)} />
            ) : null
          }
        />
      ) : null}
      {popup?.kind === 'batter'
        ? (() => {
            const r = view.rows[popup.spot - 1];
            const inLineup = new Set(view.rows.map((x) => x.player?.id));
            return (
              <PlayerPickerPopup
                title={`Spot ${popup.spot}: substitute`}
                subtitle="Pick a pinch hitter or substitute. The new player takes this row and SUB is marked."
                mode="batter"
                players={teamPlayers(viewTeamId).filter((p) => !inLineup.has(p.id))}
                onClose={() => setPopup(undefined)}
                onPick={(p) => {
                  substitute(game.id, viewTeamId, popup.spot, p.id);
                  setPopup(undefined);
                }}
                onAdd={(input) => {
                  const p = addPlayer(viewTeamId, input, false);
                  substitute(game.id, viewTeamId, popup.spot, p.id);
                  setPopup(undefined);
                }}
                extra={r.player ? <EditPlayerSection player={r.player} mode="batter" onSaved={() => setPopup(undefined)} /> : null}
              />
            );
          })()
        : null}
      {popup?.kind === 'menu' ? (
        <Popup
          title="Game"
          subtitle={`${sb.half === 'top' ? 'Top' : 'Bottom'} ${sb.inning} · ${game.inningsScheduled}-inning game · everything is saved as you chart`}
          onClose={() => setPopup(undefined)}>
          <View style={{ gap: 8 }}>
            <ChoiceButton testID="menu-save-exit" label={readOnly ? 'Exit' : 'Save and exit'} onPress={saveAndExit} />
            {readOnly ? null : game.status !== 'final' ? (
              <ChoiceButton testID="menu-end-game" label="End game…" sub="Final, mercy rule, rain, darkness…" tone="danger" onPress={() => setPopup({ kind: 'endGame' })} />
            ) : (
              <ChoiceButton
                testID="menu-resume"
                label="Resume charting"
                sub="Reopen this game as in progress"
                onPress={() => {
                  resumeGame(game.id);
                  setPopup(undefined);
                }}
              />
            )}
            <ChoiceButton label="Game page" sub="Lineups, details and score" onPress={() => router.push(`/schedule/${game.id}`)} />
            <ChoiceButton label="Keep charting" tone="muted" onPress={() => setPopup(undefined)} />
          </View>
        </Popup>
      ) : null}
      {popup?.kind === 'endGame' ? (
        <EndGamePopup
          summary={`${ourTeam?.shortName || 'Us'} ${sb.ourRuns} – ${theirTeam?.shortName || 'Them'} ${sb.theirRuns} · ${sb.half === 'top' ? 'Top' : 'Bottom'} ${sb.inning}`}
          regulationDone={regulationComplete(game, sb) || shouldAskGameOver(game, sb)}
          onClose={() => setPopup(undefined)}
          onEnd={(reason, note) => {
            endGame(game, reason, note);
            setPopup(undefined);
            saveAndExit();
          }}
        />
      ) : null}
      {popup?.kind === 'spray' && row.player ? (
        <HitterSprayPopup batter={row.player} gameId={game.id} pitcher={view.pitcher} onClose={() => setPopup(undefined)} />
      ) : null}
      {popup?.kind === 'gameOver' ? (
        <Popup
          title="Is the game over?"
          subtitle={`${game.inningsScheduled} innings are done. Score: ${ourTeam?.shortName || 'Us'} ${sb.ourRuns}, ${theirTeam?.shortName || 'Them'} ${sb.theirRuns}.`}
          onClose={() => setPopup(undefined)}>
          <View style={{ gap: 8 }}>
            <ChoiceButton
              testID="game-over-yes"
              label="Game over"
              tone="primary"
              onPress={() => {
                endGame(game, 'complete');
                setPopup(undefined);
                saveAndExit();
              }}
            />
            <ChoiceButton testID="game-over-no" label="Game continuing" sub="Extra innings: keep charting" onPress={() => setPopup(undefined)} />
          </View>
        </Popup>
      ) : null}
    </SafeAreaView>
  );
}

const END_REASONS: GameEndReason[] = ['complete', 'mercy', 'rain', 'darkness', 'time_limit', 'forfeit', 'other'];

/** Pick why the game ended (played out, or called early) and confirm. */
function EndGamePopup({
  summary,
  regulationDone,
  onEnd,
  onClose,
}: {
  summary: string;
  regulationDone: boolean;
  onEnd: (reason: GameEndReason, note?: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<GameEndReason | undefined>(regulationDone ? 'complete' : undefined);
  const [note, setNote] = useState('');
  return (
    <Popup title="End game" subtitle={`${summary}. The game is marked final; nothing is deleted and you can resume later.`} onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {END_REASONS.map((r) => (
          <ChoiceButton key={r} testID={`end-${r}`} label={END_REASON_LABELS[r]} selected={reason === r} onPress={() => setReason(r)} />
        ))}
      </View>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Note (optional), e.g. 10-run rule after 5"
        style={styles.noteInput}
      />
      <ChoiceButton
        testID="end-confirm"
        label={reason ? `End game · ${END_REASON_LABELS[reason]}` : 'Pick a reason'}
        tone={reason ? 'danger' : 'muted'}
        onPress={() => reason && onEnd(reason, note)}
      />
    </Popup>
  );
}

/** Inline editor for the current batter's or pitcher's name, number and hands. */
function EditPlayerSection({ player, mode, onSaved }: { player: Player; mode: 'batter' | 'pitcher'; onSaved: () => void }) {
  const [open, setOpen] = useState(!player.firstName && /^(Batter \d+|Pitcher)$/.test(player.lastName));
  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} style={{ paddingBottom: 10 }}>
        <Text style={styles.link}>Edit {mode === 'pitcher' ? 'current pitcher' : 'this batter'}’s name, number, hand</Text>
      </Pressable>
    );
  }
  const placeholder = /^(Batter \d+|Pitcher)$/.test(player.lastName) && !player.firstName;
  return (
    <View style={{ paddingBottom: 12, marginBottom: 8, borderBottomWidth: 1, borderColor: '#ddd' }}>
      <Text style={{ fontSize: 13, color: '#555', marginBottom: 6 }}>
        {mode === 'pitcher' ? 'Current pitcher' : 'Batter in this spot'}
      </Text>
      <PlayerForm
        mode={mode}
        submitLabel="Save"
        initial={{
          firstName: player.firstName,
          lastName: placeholder ? '' : player.lastName,
          number: player.number,
          bats: player.bats,
          throws: player.throws,
        }}
        onSubmit={(p) => {
          update('players', player.id, { ...p });
          onSaved();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  followBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#E5EEF9',
  },
  followText: { flex: 1, color: '#1f5fbf', fontWeight: '600', fontSize: 13 },
  followBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: '#1f5fbf' },
  followBtnText: { color: '#1f5fbf', fontWeight: '700', fontSize: 12 },
  root: { flex: 1, backgroundColor: '#f2f2ef' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  link: { color: Colors.light.accent, fontWeight: '700' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: '#f2f2ef',
    borderBottomWidth: 1,
    borderColor: '#ccc',
    zIndex: 2,
  },
  topBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1.5, borderColor: Paper.ink, backgroundColor: '#fff' },
  topBtnOn: { backgroundColor: Paper.ink },
  topBtnText: { fontWeight: '800', color: Paper.ink, fontSize: 14 },
  sheetTitle: { paddingHorizontal: 6, maxWidth: 260 },
  sheetKicker: { fontSize: 10, fontWeight: '800', color: Paper.label, letterSpacing: 0.6 },
  sheetName: { fontSize: 16, fontWeight: '800', color: Paper.ink },
  area: { flex: 1, overflow: 'hidden', backgroundColor: '#fff' },
  hint: { position: 'absolute', bottom: 8, left: 0, right: 0, alignItems: 'center' },
  hintText: { backgroundColor: 'rgba(26,26,26,0.75)', color: '#fff', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, fontSize: 12, overflow: 'hidden' },
  dotsBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginTop: -2, marginRight: -4 },
  dotsText: { fontSize: 14, fontWeight: '900', color: Paper.ink, letterSpacing: 1 },
  dotsBtnCorner: { position: 'absolute', top: 2, right: 4, marginTop: 0, marginRight: 0 },
  topBarItems: { flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  topBtnNarrow: { paddingHorizontal: 10, paddingVertical: 6 },
  finalBanner: { backgroundColor: Paper.ink, paddingVertical: 4, alignItems: 'center' },
  finalText: { color: '#fff', fontWeight: '800', fontSize: 12, letterSpacing: 0.5 },
  noteInput: { borderWidth: 1, borderColor: '#bbb', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 16, marginVertical: 10 },
  toast: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' },
  toastText: { backgroundColor: Paper.ink, color: '#fff', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14, fontWeight: '700', overflow: 'hidden' },
});
