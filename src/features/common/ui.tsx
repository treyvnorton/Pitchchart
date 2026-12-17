/**
 * Small, dependency-free UI kit used by the team, roster, opponent and
 * schedule screens. Plain React Native so it works on iOS, Android and web.
 */
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

export const palette = {
  paper: '#FBFAF6',
  card: '#FFFFFF',
  ink: '#1B1F24',
  inkSoft: '#5E6670',
  line: '#E3E1DA',
  accent: '#1f5fbf',
  accentSoft: '#E5EEF9',
  win: '#1E7B45',
  winSoft: '#E3F3EA',
  loss: '#B3261E',
  lossSoft: '#FBE9E7',
  tie: '#6B6F76',
  live: '#C76A00',
  liveSoft: '#FFF1DE',
};

export function Screen({
  children,
  scroll = true,
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  if (!scroll) return <View style={[styles.screen, style]}>{children}</View>;
  return (
    <ScrollView
      // iOS draws the navigation header over the screen; let the system inset
      // the content so the top of the form isn't hidden behind it.
      contentInsetAdjustmentBehavior="automatic"
      style={styles.screenBg}
      contentContainerStyle={[styles.screenContent, style]}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Title({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.title}>{children}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title.toUpperCase()}</Text>
      {right}
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function ListRow({
  title,
  subtitle,
  left,
  right,
  onPress,
  last,
  testID,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  left?: React.ReactNode;
  right?: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && onPress && styles.pressed]}>
      {left ? <View style={styles.rowLeft}>{left}</View> : null}
      <View style={{ flex: 1 }}>
        {typeof title === 'string' ? <Text style={styles.rowTitle}>{title}</Text> : title}
        {subtitle ? (
          typeof subtitle === 'string' ? <Text style={styles.rowSub}>{subtitle}</Text> : subtitle
        ) : null}
      </View>
      {right ? <View style={styles.rowRight}>{right}</View> : null}
      {onPress ? <Text style={styles.chevron}>›</Text> : null}
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  small,
  testID,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  small?: boolean;
  testID?: string;
}) {
  const k = buttonKinds[kind];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: k.bg, borderColor: k.border },
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.75 },
      ]}>
      <Text style={[styles.buttonLabel, small && { fontSize: 14 }, { color: k.fg }]}>{label}</Text>
    </Pressable>
  );
}

const buttonKinds = {
  primary: { bg: palette.accent, fg: '#fff', border: palette.accent },
  secondary: { bg: palette.card, fg: palette.accent, border: palette.line },
  danger: { bg: palette.card, fg: palette.loss, border: palette.line },
  ghost: { bg: 'transparent', fg: palette.accent, border: 'transparent' },
};

export function Field({
  label,
  hint,
  ...input
}: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor="#A3A8AF" style={styles.input} {...input} />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.segment}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(o.value)}
              style={[styles.segmentItem, on && styles.segmentOn]}>
              <Text style={[styles.segmentLabel, on && styles.segmentLabelOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Multi-select chips, e.g. for positions. */
export function Chips({
  label,
  values,
  options,
  onChange,
}: {
  label?: string;
  values: string[];
  options: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.chips}>
        {options.map((o) => {
          const on = values.includes(o);
          return (
            <Pressable
              key={o}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(on ? values.filter((v) => v !== o) : [...values, o])}
              style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.chipLabel, on && { color: '#fff' }]}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ToggleRow({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <View style={[styles.toggleRow]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{label}</Text>
        {hint ? <Text style={styles.rowSub}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'win' | 'loss' | 'live' | 'accent';
}) {
  const t = {
    neutral: { bg: '#EEEDE8', fg: palette.inkSoft },
    win: { bg: palette.winSoft, fg: palette.win },
    loss: { bg: palette.lossSoft, fg: palette.loss },
    live: { bg: palette.liveSoft, fg: palette.live },
    accent: { bg: palette.accentSoft, fg: palette.accent },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text style={[styles.badgeLabel, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

/** Circle with a jersey number, like a roster avatar. */
export function Jersey({ number, muted }: { number?: string; muted?: boolean }) {
  return (
    <View style={[styles.jersey, muted && { backgroundColor: '#ECEBE6' }]}>
      <Text style={[styles.jerseyText, muted && { color: palette.inkSoft }]}>
        {number && number.length ? number : '–'}
      </Text>
    </View>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
      <Text style={[styles.rowTitle, { textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[styles.rowSub, { textAlign: 'center', marginTop: 4 }]}>{body}</Text> : null}
      {action ? <View style={{ marginTop: 14 }}>{action}</View> : null}
    </Card>
  );
}

export function StatTiles({ items }: { items: { label: string; value: string | number }[] }) {
  return (
    <View style={styles.tiles}>
      {items.map((i) => (
        <View key={i.label} style={styles.tile}>
          <Text style={styles.tileValue}>{i.value}</Text>
          <Text style={styles.tileLabel}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function ButtonRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.buttonRow}>{children}</View>;
}

export const styles = StyleSheet.create({
  screenBg: { flex: 1, backgroundColor: palette.paper },
  screen: { flex: 1, backgroundColor: palette.paper, padding: 16 },
  screenContent: { padding: 16, paddingBottom: 120, width: '100%', maxWidth: 900, alignSelf: 'center' },
  title: { fontSize: 28, fontWeight: '700', color: palette.ink },
  sub: { fontSize: 15, color: palette.inkSoft, marginTop: 2 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, color: palette.inkSoft },
  card: {
    backgroundColor: palette.card,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: 52 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  rowLeft: { marginRight: 12 },
  rowRight: { marginLeft: 12, alignItems: 'flex-end' },
  rowTitle: { fontSize: 16, fontWeight: '600', color: palette.ink },
  rowSub: { fontSize: 13, color: palette.inkSoft, marginTop: 2 },
  chevron: { fontSize: 22, color: '#B8BCC2', marginLeft: 8 },
  pressed: { opacity: 0.6 },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { paddingVertical: 7, paddingHorizontal: 12 },
  buttonLabel: { fontSize: 16, fontWeight: '600' },
  buttonRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 8 },
  label: { fontSize: 13, fontWeight: '600', color: palette.inkSoft, marginBottom: 6 },
  hint: { fontSize: 12, color: palette.inkSoft, marginTop: 4 },
  input: {
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: palette.ink,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#EEEDE8',
    borderRadius: 10,
    padding: 3,
  },
  segmentItem: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  segmentOn: { backgroundColor: palette.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 2 },
  segmentLabel: { fontSize: 14, fontWeight: '600', color: palette.inkSoft },
  segmentLabelOn: { color: palette.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.card,
  },
  chipOn: { backgroundColor: palette.accent, borderColor: palette.accent },
  chipLabel: { fontSize: 14, fontWeight: '600', color: palette.ink },
  toggleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, marginBottom: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeLabel: { fontSize: 12, fontWeight: '700' },
  jersey: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: palette.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jerseyText: { fontSize: 16, fontWeight: '700', color: palette.accent },
  tiles: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  tile: {
    flexGrow: 1,
    minWidth: 80,
    backgroundColor: palette.card,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tileValue: { fontSize: 22, fontWeight: '700', color: palette.ink },
  tileLabel: { fontSize: 12, color: palette.inkSoft, marginTop: 2, fontWeight: '600' },
});
