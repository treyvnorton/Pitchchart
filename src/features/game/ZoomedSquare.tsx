/**
 * One at-bat square, zoomed to fill the screen, styled like the paper box.
 * The charter taps the next ball or strike box to record a pitch, draws the
 * batted ball on the field, and reads the count and result.
 */
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg from 'react-native-svg';

import { Colors, Paper } from '@/constants/theme';
import { PA_RESULT_LABELS } from '@/data/pitchTypes';
import { playerName } from '@/data/repo';
import type { FieldPoint, Pitch } from '@/data/types';
import { BattedBallLine, FieldDiagram } from './sheet/FieldDiagram';
import { clampFieldPoint, toField } from './sheet/geometry';
import { SprayButton } from './HitterSprayPopup';
import { PriorAtBats } from './PriorAtBats';
import { ResultMark } from './sheet/PaperSheet';
import type { RowView, SquareView } from './sheetView';

export interface ZoomedSquareProps {
  width: number;
  height: number;
  row: RowView;
  column: number;
  sq: SquareView;
  /** This batter's earlier at-bats in the game. */
  priors?: SquareView[];
  currentPitcherId?: string;
  onSpray?: () => void;
  /** Field line being drawn / waiting for its type. */
  pendingLine?: FieldPoint;
  onBallBox: () => void;
  onStrikeBox: () => void;
  onPitchPress: (p: Pitch) => void;
  onBatterPress: () => void;
  onLineDrawn: (p: FieldPoint) => void;
  onLineDrawing: (p: FieldPoint | undefined) => void;
  onResultPress: () => void;
  onOther: () => void;
  onUndo: () => void;
  onNext: () => void;
  /** Following another device's chart, or a player/fan: look, don't touch. */
  readOnly?: boolean;
}

const FIELD_VIEW = { w: 260, h: 215, homeX: 130, homeY: 200, r: 175 };

export function ZoomedSquare(props: ZoomedSquareProps) {
  const { width, height, row, column, sq, pendingLine } = props;
  const pa = sq.pa;
  const landscape = width > height * 1.15;
  // Short portrait screens (phones): tighten the header so the whole square fits.
  const compact = !landscape && height < 760;
  const closed = !!pa?.result;
  const awaiting = sq.awaitingInPlay;
  const needLine = awaiting && !pa?.hitLocation && !pendingLine;

  const canPitch = !closed && !awaiting;

  const strip = Math.max(10, sq.pitches.length + (canPitch ? 1 : 0));
  const player = row.player;

  // -- field drawing -------------------------------------------------------
  const fieldBox = useRef({ w: 1, h: 1 });
  const scale = () => {
    const { w, h } = fieldBox.current;
    const k = Math.min(w / FIELD_VIEW.w, h / FIELD_VIEW.h);
    const ox = (w - FIELD_VIEW.w * k) / 2;
    const oy = (h - FIELD_VIEW.h * k) / 2;
    return { k, ox, oy };
  };
  const toPoint = (e: GestureResponderEvent): FieldPoint => {
    const { k, ox, oy } = scale();
    const x = (e.nativeEvent.locationX - ox) / k;
    const y = (e.nativeEvent.locationY - oy) / k;
    return clampFieldPoint(toField(x, y, FIELD_VIEW.homeX, FIELD_VIEW.homeY, FIELD_VIEW.r));
  };
  const [drawing, setDrawing] = useState(false);

  const line = pa?.hitLocation ?? pendingLine;

  const field = (
    <View
      style={[styles.fieldWrap, !landscape && styles.fieldWrapPortrait]}
      onLayout={(e) => (fieldBox.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onStartShouldSetResponder={() => needLine && !props.readOnly}
      onMoveShouldSetResponder={() => needLine}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        setDrawing(true);
        props.onLineDrawing(toPoint(e));
      }}
      onResponderMove={(e) => props.onLineDrawing(toPoint(e))}
      onResponderRelease={(e) => {
        setDrawing(false);
        props.onLineDrawn(toPoint(e));
      }}
      onResponderTerminate={() => {
        setDrawing(false);
        props.onLineDrawing(undefined);
      }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${FIELD_VIEW.w} ${FIELD_VIEW.h}`} pointerEvents="none">
        <FieldDiagram homeX={FIELD_VIEW.homeX} homeY={FIELD_VIEW.homeY} r={FIELD_VIEW.r} stroke={2.2} bases={sq.basesAtStart} />
        {line ? (
          <BattedBallLine
            type={pa?.battedBallType}
            end={line}
            homeX={FIELD_VIEW.homeX}
            homeY={FIELD_VIEW.homeY}
            r={FIELD_VIEW.r}
            width={drawing ? 2.5 : 3}
          />
        ) : null}
      </Svg>
      {needLine ? (
        <View style={styles.fieldHint} pointerEvents="none">
          <Text style={styles.fieldHintText}>Draw from home plate to where the ball went</Text>
        </View>
      ) : null}
    </View>
  );

  const header = (
    <View style={[styles.headerRow, compact && styles.headerRowCompact]}>
      <Text style={[styles.spot, compact && styles.spotCompact]}>{row.spot}</Text>
      <Pressable style={styles.nameBox} onPress={props.onBatterPress} accessibilityLabel="Batter: edit or substitute">
        <Text style={styles.label}>NAME</Text>
        <Text style={[styles.name, compact && styles.nameCompact]} numberOfLines={1}>
          {playerName(player) || 'Tap to set name'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Text style={styles.label}># {player?.number ? <Text style={styles.pen}>{player.number}</Text> : '—'}</Text>
          <Text style={styles.label}>
            {(['L', 'R', 'S'] as const).map((b) => (
              <Text key={b} style={player?.bats === b ? styles.circled : undefined}>
                {` ${b} `}
              </Text>
            ))}
          </Text>
          {row.subbed ? <Text style={styles.subTag}>SUB</Text> : null}
        </View>
      </Pressable>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.label}>AT-BAT</Text>
        <Text style={styles.big}>{column}</Text>
      </View>
    </View>
  );

  // Pitch strip: one column per pitch. The pitch type is written in the
  // BALL row or the STRIKE row; tapping a row in the next column records it.
  const stripRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const stripWidth = useRef(0);
  // Keep the next open pitch column in view without hiding the BALL / STRIKE
  // labels: scroll only as far as that column needs, never past it.
  const keepNextColumnInView = () => {
    if (!stripWidth.current) return;
    const needed = STRIP_LABEL + (sq.pitches.length + 1) * CELL;
    stripRef.current?.scrollTo({ x: Math.max(0, needed - stripWidth.current), animated: false });
  };
  // A new pitch doesn't change the strip's size until it outgrows 10 columns.
  useEffect(keepNextColumnInView, [sq.pitches.length]);
  const isBall = (p: Pitch) => p.result === 'B' || p.result === 'HB';
  const stripView = (
    <ScrollView
      horizontal
      ref={stripRef}
      onLayout={(e) => {
        stripWidth.current = e.nativeEvent.layout.width;
        keepNextColumnInView();
      }}
      onContentSizeChange={keepNextColumnInView}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ flexDirection: 'row' }}>
      <View>
        <View style={styles.stripHeadCell} />
        <View style={styles.stripLabelCell}>
          <Text style={styles.pr}>BALL</Text>
        </View>
        <View style={styles.stripLabelCell}>
          <Text style={styles.pr}>STRIKE</Text>
        </View>
      </View>
      {Array.from({ length: strip }, (_, i) => {
        const p = sq.pitches[i];
        const isNext = !p && i === sq.pitches.length && canPitch;
        const cell = (row: 'ball' | 'strike') => {
          const mine = p && (row === 'ball') === isBall(p);
          return (
            <Pressable
              testID={isNext ? `${row}-box` : undefined}
              accessibilityLabel={isNext ? `Record ${row}` : mine ? `Edit pitch ${i + 1}` : undefined}
              disabled={!isNext && !mine}
              onPress={() => (mine ? props.onPitchPress(p) : row === 'ball' ? props.onBallBox() : props.onStrikeBox())}
              style={({ pressed }) => [
                styles.stripCell,
                isNext && styles.boxNext,
                mine && p.result === 'HB' && { backgroundColor: Paper.highlight },
                pressed && { opacity: 0.5 },
              ]}>
              {mine ? (
                <>
                  <Text style={styles.stripPen}>{p.type}</Text>
                  {p.result !== 'B' ? <Text style={styles.stripSub}>{p.result === 'HB' ? 'HBP' : p.result}</Text> : null}
                </>
              ) : isNext ? (
                <Text style={styles.boxHint}>+</Text>
              ) : null}
            </Pressable>
          );
        };
        return (
          <View key={i}>
            <View style={styles.stripHeadCell}>
              <Text style={styles.stripNum}>{i + 1}</Text>
            </View>
            {cell('ball')}
            {cell('strike')}
          </View>
        );
      })}
    </ScrollView>
  );

  const result = pa?.result;
  const bottom = (
    <View style={styles.bottomRow}>
      <View>
        <Text style={styles.label}>INN</Text>
        <View style={[styles.smallBox, { width: 44 }]}>
          <Text style={styles.boxPen}>{pa?.inning ?? ''}</Text>
        </View>
      </View>
      <View>
        <Text style={styles.label}>COUNT</Text>
        <View style={[styles.smallBox, { width: 64 }]}>
          <Text style={closed ? styles.boxPen : styles.countLive}>
            {`${pa?.endBalls ?? sq.count.balls}-${pa?.endStrikes ?? sq.count.strikes}`}
          </Text>
        </View>
      </View>
      <Pressable style={{ flex: 1 }} onPress={props.onResultPress} disabled={!pa || (!result && !awaiting)}>
        <Text style={styles.label}>RESULT</Text>
        <View style={[styles.smallBox, { alignSelf: 'stretch' }, awaiting && !result && styles.boxNext]}>
          {result ? (
            <Svg width={160} height={34} viewBox="0 0 160 34">
              <ResultMark result={result} notation={pa?.notation} cx={80} cy={25} size={22} />
            </Svg>
          ) : (
            <Text style={styles.boxHint}>{awaiting ? (pa?.hitLocation ? 'Tap to pick outcome' : 'Ball in play') : ''}</Text>
          )}
        </View>
      </Pressable>
    </View>
  );

  const actions = (
    <View style={styles.actions}>
      {props.readOnly ? null : (
        <>
          <Pressable style={styles.actionBtn} onPress={props.onOther} disabled={closed} testID="other-button">
            <Text style={[styles.actionText, closed && { color: '#aaa' }]}>Other…</Text>
          </Pressable>
          <Pressable style={styles.actionBtn} onPress={props.onUndo} disabled={!pa} testID="undo-button">
            <Text style={[styles.actionText, !pa && { color: '#aaa' }]}>↶ Undo</Text>
          </Pressable>
        </>
      )}
      {closed ? (
        <Pressable style={[styles.actionBtn, styles.nextBtn]} onPress={props.onNext} testID="next-batter">
          <Text style={[styles.actionText, { color: '#fff' }]}>Next batter ↑</Text>
        </Pressable>
      ) : null}
      <PriorAtBats priors={props.priors ?? []} currentPitcherId={props.currentPitcherId} />
      {props.onSpray && row.player ? <SprayButton onPress={props.onSpray} /> : null}
    </View>
  );

  const statusLine = closed ? (
    <Text style={styles.status}>
      {PA_RESULT_LABELS[result!]}
      {result === 'OUT_ON_BASES' ? ' — same batter leads off next inning.' : ''} · At-bat over. Swipe up for the next batter.
    </Text>
  ) : awaiting ? (
    <Text style={styles.status}>{pa?.hitLocation ? 'Pick the batted ball type and outcome.' : 'Ball in play: draw the line on the field.'}</Text>
  ) : (
    <Text style={styles.status}>After each pitch, tap the BALL or STRIKE row in the next column.</Text>
  );

  if (landscape) {
    return (
      <View style={[styles.paper, { width, height, flexDirection: 'row' }]}>
        <View style={{ flex: 1.1, padding: 14, gap: 12 }}>
          {header}
          {stripView}
          {bottom}
          {statusLine}
          {actions}
        </View>
        <View style={{ flex: 1, padding: 10 }}>{field}</View>
      </View>
    );
  }
  return (
    <View style={[styles.paper, { width, height, padding: compact ? 8 : 12, gap: compact ? 6 : 10 }]}>
      {/* Fixed parts never shrink; only the field gives up space, so the
          BALL and STRIKE rows are always fully visible. */}
      <View style={styles.noShrink}>{header}</View>
      <View style={styles.noShrink}>{stripView}</View>
      <View style={{ flex: 1, minHeight: 0 }}>{field}</View>
      <View style={styles.noShrink}>{bottom}</View>
      {compact ? null : <View style={styles.noShrink}>{statusLine}</View>}
      <View style={styles.noShrink}>{actions}</View>
    </View>
  );
}

const CELL = 52;
const STRIP_LABEL = 62;
const styles = StyleSheet.create({
  paper: { backgroundColor: '#fff' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: Paper.rowShade, padding: 10, borderRadius: 4 },
  spot: { fontSize: 44, fontWeight: '800', color: Paper.ink, width: 44, textAlign: 'center' },
  nameBox: { flex: 1, gap: 2 },
  label: { fontSize: 11, fontWeight: '700', color: Paper.label, letterSpacing: 0.5 },
  name: { fontSize: 22, fontWeight: '700', color: Paper.pen, borderBottomWidth: 1, borderColor: Paper.line, paddingBottom: 2 },
  pen: { color: Paper.pen, fontSize: 15 },
  circled: { color: Paper.pen, fontWeight: '800', textDecorationLine: 'underline' },
  subTag: { fontSize: 11, fontWeight: '800', color: Paper.pen, borderWidth: 1, borderColor: Paper.pen, borderRadius: 6, paddingHorizontal: 5 },
  big: { fontSize: 26, fontWeight: '800', color: Paper.ink },
  stripHeadCell: { height: 20, width: CELL, backgroundColor: Paper.shade, borderRightWidth: 0.5, borderColor: Paper.line, alignItems: 'center', justifyContent: 'center' },
  stripLabelCell: { height: CELL, width: STRIP_LABEL, borderBottomWidth: 0.5, borderColor: Paper.line, alignItems: 'center', justifyContent: 'center' },
  pr: { fontWeight: '800', fontSize: 12, color: Paper.ink, letterSpacing: 0.5 },
  stripNum: { fontSize: 10, color: Paper.line, fontWeight: '600' },
  stripCell: { height: CELL, width: CELL, borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: Paper.line, alignItems: 'center', justifyContent: 'center' },
  stripPen: { color: Paper.pen, fontWeight: '800', fontSize: 17 },
  stripSub: { color: Paper.pen, fontWeight: '700', fontSize: 10, marginTop: 1 },
  boxNext: { borderColor: Colors.light.accent, borderWidth: 2.5, backgroundColor: '#eef4ff' },
  boxPen: { color: Paper.pen, fontWeight: '800', fontSize: 16, textAlign: 'center' },
  boxHint: { color: '#8aa6d6', fontWeight: '700', fontSize: 16 },
  countLive: { color: '#999', fontSize: 18 },
  bottomRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-end' },
  smallBox: { height: 42, borderWidth: 1.2, borderColor: Paper.line, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' },
  actionBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1.5, borderColor: Paper.ink },
  nextBtn: { backgroundColor: Colors.light.accent, borderColor: Colors.light.accent },
  actionText: { fontWeight: '800', fontSize: 15, color: Paper.ink },
  status: { color: '#555', fontSize: 13 },
  fieldWrap: { flex: 1, minHeight: 180 },
  fieldHint: { position: 'absolute', top: 6, left: 0, right: 0, alignItems: 'center' },
  fieldWrapPortrait: { minHeight: 0 },
  noShrink: { flexShrink: 0 },
  headerRowCompact: { padding: 6, gap: 10 },
  spotCompact: { fontSize: 32, width: 34 },
  nameCompact: { fontSize: 18 },
  fieldHintText: { backgroundColor: Colors.light.accent, color: '#fff', fontWeight: '700', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, overflow: 'hidden' },
});
