/**
 * The corner scoreboard (runs, outs, men on base, inning) and the pitcher
 * indicator. Everything here is set by hand; every pitch saves a copy.
 */
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Polygon } from "react-native-svg";

import { Colors, Paper } from "@/constants/theme";
import { playerShortName } from "@/data/repo";
import type { Player, Scoreboard as SB } from "@/data/types";

export function ScoreboardCorner({
  sb,
  ourName,
  theirName,
  compact,
  onRuns,
  onOut,
  onBase,
  onInning,
}: {
  sb: SB;
  ourName: string;
  theirName: string;
  compact?: boolean;
  onRuns: (side: "ours" | "theirs", delta: number) => void;
  onOut: (n: 1 | 2 | 3) => void;
  onBase: (b: 1 | 2 | 3) => void;
  onInning: (dir: 1 | -1) => void;
}) {
  const runs = (side: "ours" | "theirs", label: string, value: number) => (
    <View style={styles.runRow}>
      <Text
        style={[styles.team, compact && { width: 36, fontSize: 12 }]}
        numberOfLines={1}
      >
        {label}
      </Text>
      <Pressable
        hitSlop={6}
        style={[styles.pm, compact && styles.pmCompact]}
        onPress={() => onRuns(side, -1)}
        accessibilityLabel={`${label} run minus`}
      >
        <Text style={styles.pmText}>−</Text>
      </Pressable>
      <Text style={[styles.runs, compact && { width: 20, fontSize: 16 }]}>
        {value}
      </Text>
      <Pressable
        hitSlop={6}
        style={[styles.pm, compact && styles.pmCompact]}
        onPress={() => onRuns(side, 1)}
        accessibilityLabel={`${label} run plus`}
      >
        <Text style={styles.pmText}>+</Text>
      </Pressable>
    </View>
  );
  const S = 46;
  const base = (b: 1 | 2 | 3, cx: number, cy: number, on: boolean) => (
    <Polygon
      key={b}
      points={`${cx},${cy - 9} ${cx + 9},${cy} ${cx},${cy + 9} ${cx - 9},${cy}`}
      fill={on ? Paper.pen : "#fff"}
      stroke={Paper.ink}
      strokeWidth={1.5}
    />
  );
  return (
    <View style={[styles.box, compact && { gap: 6, paddingHorizontal: 6 }]}>
      <View style={{ gap: 2 }}>
        {runs("theirs", theirName, sb.theirRuns)}
        {runs("ours", ourName, sb.ourRuns)}
      </View>
      <View style={styles.inningCol}>
        <Pressable
          hitSlop={4}
          onPress={() => onInning(-1)}
          accessibilityLabel="Previous half inning"
        >
          <Text style={styles.arrow}>◀</Text>
        </Pressable>
        <Text
          style={[styles.inning, compact && { fontSize: 16, minWidth: 32 }]}
        >
          {sb.half === "top" ? "▲" : "▼"} {sb.inning}
        </Text>
        <Pressable
          hitSlop={4}
          onPress={() => onInning(1)}
          accessibilityLabel="Next half inning"
        >
          <Text style={styles.arrow}>▶</Text>
        </Pressable>
      </View>
      <View style={{ alignItems: "center" }}>
        <View style={{ width: S, height: S - 6 }}>
          <Svg width={S} height={S - 6} viewBox={`0 0 ${S} ${S - 6}`}>
            {base(2, S / 2, 11, sb.on2)}
            {base(3, S / 2 - 13, 24, sb.on3)}
            {base(1, S / 2 + 13, 24, sb.on1)}
          </Svg>
          {/* Tap targets over the bases (kept off the SVG so web gets no responder props on svg). */}
          {(
            [
              [2, S / 2, 11],
              [3, S / 2 - 13, 24],
              [1, S / 2 + 13, 24],
            ] as const
          ).map(([b, cx, cy]) => (
            <Pressable
              key={b}
              onPress={() => onBase(b)}
              accessibilityLabel={`Runner on ${b === 1 ? "first" : b === 2 ? "second" : "third"}`}
              testID={`base-${b}`}
              style={{
                position: "absolute",
                left: cx - 11,
                top: cy - 11,
                width: 22,
                height: 22,
              }}
            />
          ))}
        </View>
        <View style={styles.outs}>
          {([1, 2, 3] as const).map((n) => (
            <Pressable
              key={n}
              hitSlop={5}
              onPress={() => onOut(n)}
              accessibilityLabel={`${n} out${n > 1 ? "s" : ""}`}
              testID={`out-${n}`}
            >
              <View style={[styles.dot, sb.outs >= n && styles.dotOn]} />
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

export function PitcherIndicator({
  pitcher,
  pitches,
  compact,
  onPress,
}: {
  pitcher?: Player;
  pitches: number;
  compact?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[
        styles.pitcher,
        compact && { maxWidth: 96, paddingHorizontal: 7 },
      ]}
      onPress={onPress}
      accessibilityLabel="Change pitcher"
      testID="pitcher-indicator"
    >
      <Text style={styles.label}>PITCHING</Text>
      <Text
        style={[styles.pitcherName, compact && { fontSize: 13 }]}
        numberOfLines={1}
      >
        {pitcher?.number ? `#${pitcher.number} ` : ""}
        {playerShortName(pitcher) || "Set pitcher"}
      </Text>
      <Text style={styles.pc}>
        {pitches} {pitches === 1 ? "pitch" : "pitches"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: Paper.ink,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  runRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  team: { width: 70, fontWeight: "700", fontSize: 13, color: Paper.ink },
  pm: {
    width: 26,
    height: 22,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "#999",
    alignItems: "center",
    justifyContent: "center",
  },
  pmCompact: { width: 24 },
  pmText: { fontSize: 16, fontWeight: "800", lineHeight: 18 },
  runs: {
    width: 24,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: Paper.ink,
  },
  inningCol: { alignItems: "center", flexDirection: "row", gap: 4 },
  inning: {
    fontSize: 18,
    fontWeight: "800",
    color: Paper.ink,
    minWidth: 40,
    textAlign: "center",
  },
  arrow: { fontSize: 12, color: "#777", paddingHorizontal: 2 },
  outs: { flexDirection: "row", gap: 6, marginTop: -2 },
  dot: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: Paper.ink,
    backgroundColor: "#fff",
  },
  dotOn: {
    backgroundColor: Colors.light.danger,
    borderColor: Colors.light.danger,
  },
  pitcher: {
    borderWidth: 1.5,
    borderColor: Paper.ink,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: "#fff",
    maxWidth: 170,
  },
  label: {
    fontSize: 10,
    fontWeight: "800",
    color: Paper.label,
    letterSpacing: 0.5,
  },
  pitcherName: { fontSize: 15, fontWeight: "800", color: Paper.pen },
  pc: { fontSize: 11, color: "#555" },
});
