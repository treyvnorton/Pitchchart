/**
 * Small building blocks for the stat report screens: segmented control,
 * chips, section headers and a horizontally scrolling stat table with a
 * fixed first column (like GameChanger's stat grids).
 */
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';

const C = Colors.light;

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.segItem, on && s.segOn]}>
            <Text style={[s.segText, on && s.segTextOn]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** Horizontal row of chips for picking one report or view. */
export function ChipRow<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} on={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </ScrollView>
  );
}

export function SectionTitle({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{children}</Text>
      {sub ? <Text style={s.sectionSub}>{sub}</Text> : null}
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <Text style={s.empty}>{text}</Text>;
}

export function Note({ children }: { children: ReactNode }) {
  return <Text style={s.note}>{children}</Text>;
}

export function StatTiles({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={s.tiles}>
      {items.map((it) => (
        <View key={it.label} style={s.tile}>
          <Text style={s.tileValue}>{it.value}</Text>
          <Text style={s.tileLabel}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

export interface Column<R> {
  key: string;
  title: string;
  width?: number;
  render: (row: R) => string | number;
  /** Optional 0..1 value to shade the cell (heat map). */
  heat?: (row: R) => number | null;
}

/**
 * A stat grid. The first column (row label) stays put while the stat columns
 * scroll sideways, so wide reports work on a phone.
 */
export function StatTable<R>({
  rows,
  label,
  labelTitle = '',
  columns,
  labelWidth = 120,
  onPressRow,
  rowKey,
  dimRow,
}: {
  rows: R[];
  label: (row: R) => string;
  labelTitle?: string;
  columns: Column<R>[];
  labelWidth?: number;
  onPressRow?: (row: R) => void;
  rowKey: (row: R, i: number) => string;
  /** Rows with too little data render faded. */
  dimRow?: (row: R) => boolean;
}) {
  return (
    <View style={s.table}>
      <View style={{ width: labelWidth }}>
        <Text style={[s.th, s.labelCell]} numberOfLines={1}>
          {labelTitle}
        </Text>
        {rows.map((r, i) => (
          <Pressable key={rowKey(r, i)} onPress={onPressRow ? () => onPressRow(r) : undefined} style={[s.tdWrap, i % 2 === 1 && s.zebra]}>
            <Text style={[s.td, s.labelCell, onPressRow && s.link, dimRow?.(r) && s.dim]} numberOfLines={1}>
              {label(r)}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View>
          <View style={s.tr}>
            {columns.map((c) => (
              <Text key={c.key} style={[s.th, { width: c.width ?? 54 }]} numberOfLines={1}>
                {c.title}
              </Text>
            ))}
          </View>
          {rows.map((r, i) => (
            <View key={rowKey(r, i)} style={[s.tr, i % 2 === 1 && s.zebra]}>
              {columns.map((c) => {
                const h = c.heat?.(r);
                return (
                  <View
                    key={c.key}
                    style={[s.tdWrap, { width: c.width ?? 54 }, h != null && { backgroundColor: heatColor(h) }]}>
                    <Text style={[s.td, s.num, dimRow?.(r) && s.dim]} numberOfLines={1}>
                      {c.render(r)}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/** White to accent blue, for percentages. */
export function heatColor(v: number): string {
  const t = Math.max(0, Math.min(1, v));
  const a = Math.round(t * 0.75 * 100) / 100;
  return `rgba(31, 95, 191, ${a})`;
}

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  pad: { paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { color: C.textSecondary },
  h1: { fontSize: 22, fontWeight: '700', color: C.text },
  h2: { fontSize: 17, fontWeight: '700', color: C.text },
  card: {
    marginHorizontal: 16,
    marginVertical: 6,
    padding: 12,
    borderRadius: 10,
    backgroundColor: C.backgroundElement,
  },
  button: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: C.accent,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '700' },
  linkText: { color: C.accent, fontWeight: '600' },
});

const s = StyleSheet.create({
  seg: {
    flexDirection: 'row',
    backgroundColor: C.backgroundElement,
    borderRadius: 9,
    padding: 2,
    marginHorizontal: 16,
    marginVertical: 8,
  },
  segItem: { flex: 1, paddingVertical: 7, borderRadius: 7, alignItems: 'center' },
  segOn: { backgroundColor: C.background, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { color: C.textSecondary, fontWeight: '600', fontSize: 13 },
  segTextOn: { color: C.text },
  chipRow: { paddingHorizontal: 16, paddingVertical: 6, gap: 6 },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.background,
  },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  chipText: { color: C.text, fontSize: 13, fontWeight: '500' },
  chipTextOn: { color: '#fff' },
  section: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: C.text },
  sectionSub: { color: C.textSecondary, fontSize: 12, marginTop: 2 },
  empty: { color: C.textSecondary, textAlign: 'center', padding: 24 },
  note: { color: C.textSecondary, fontSize: 12, paddingHorizontal: 16, paddingVertical: 4 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 8, paddingVertical: 4 },
  tile: { minWidth: 72, flexGrow: 1, padding: 10, borderRadius: 10, backgroundColor: C.backgroundElement, alignItems: 'center' },
  tileValue: { fontSize: 20, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] },
  tileLabel: { fontSize: 11, color: C.textSecondary, marginTop: 2, fontWeight: '600' },
  table: { flexDirection: 'row', marginHorizontal: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.border },
  tr: { flexDirection: 'row' },
  th: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    fontSize: 11,
    fontWeight: '700',
    color: C.textSecondary,
    textAlign: 'right',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: C.border,
  },
  tdWrap: { height: 34, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#eee' },
  td: { paddingHorizontal: 6, fontSize: 13, color: C.text },
  num: { textAlign: 'right', fontVariant: ['tabular-nums'] },
  labelCell: { textAlign: 'left', paddingLeft: 8 },
  zebra: { backgroundColor: '#fafafa' },
  link: { color: C.accent, fontWeight: '600' },
  dim: { color: '#aaa' },
});
