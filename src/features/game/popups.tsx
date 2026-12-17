/**
 * Pop-ups used while charting: pitch type (with Hit by pitch for balls),
 * strike follow-up, batted ball type, ball-in-play outcome, Other outcomes,
 * and player pickers for pitching changes and substitutions.
 */
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Colors, Paper } from '@/constants/theme';
import { BATTED_BALL_LABELS, PA_RESULT_LABELS, PA_RESULT_SHORT } from '@/data/pitchTypes';
import { playerName } from '@/data/repo';
import type { BattedBallType, Bats, PAResult, PitchType, PitchTypeCode, Player, Throws } from '@/data/types';

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

export function Popup({
  title,
  subtitle,
  onClose,
  children,
  wide,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.card, wide && styles.cardWide]} onPress={() => {}}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{title}</Text>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
              <Text style={styles.close}>✕</Text>
            </Pressable>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ChoiceButton({
  label,
  sub,
  onPress,
  selected,
  tone,
  flex,
  testID,
}: {
  label: string;
  sub?: string;
  onPress: () => void;
  selected?: boolean;
  tone?: 'primary' | 'danger' | 'muted';
  flex?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        flex && { flex: 1 },
        tone === 'primary' && styles.choicePrimary,
        tone === 'danger' && styles.choiceDanger,
        tone === 'muted' && styles.choiceMuted,
        selected && styles.choiceSelected,
        pressed && { opacity: 0.6 },
      ]}>
      <Text
        style={[
          styles.choiceText,
          (tone === 'primary' || tone === 'danger') && { color: '#fff' },
          selected && { color: '#5a3b00' },
        ]}>
        {label}
      </Text>
      {sub ? (
        <Text style={[styles.choiceSub, (tone === 'primary' || tone === 'danger') && { color: 'rgba(255,255,255,0.85)' }]}>{sub}</Text>
      ) : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Pitch type
// ---------------------------------------------------------------------------

export function PitchTypePopup({
  kind,
  pitchTypes,
  current,
  currentHbp = false,
  canHbp,
  onPick,
  onClose,
}: {
  kind: 'ball' | 'strike';
  pitchTypes: PitchType[];
  /** When editing a recorded pitch. */
  current?: PitchTypeCode;
  currentHbp?: boolean;
  canHbp: boolean;
  onPick: (type: PitchTypeCode, hbp: boolean) => void;
  onClose: () => void;
}) {
  const [hbp, setHbp] = useState(currentHbp);
  const editing = !!current;
  return (
    <Popup
      title={editing ? 'Edit pitch' : kind === 'ball' ? 'Ball: pitch type?' : 'Strike: pitch type?'}
      subtitle={kind === 'ball' && canHbp ? 'Tap Hit by pitch first if the batter was hit, then the pitch type.' : undefined}
      onClose={onClose}>
      <View style={styles.grid}>
        {pitchTypes
          .filter((t) => t.active)
          .map((t) => (
            <ChoiceButton
              key={t.code}
              testID={`pitch-type-${t.code}`}
              label={t.code}
              sub={t.name}
              selected={current === t.code}
              onPress={() => onPick(t.code, hbp)}
            />
          ))}
      </View>
      {kind === 'ball' && canHbp ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <ChoiceButton
            testID="hbp-toggle"
            flex
            label={hbp ? '✓ Hit by pitch' : 'Hit by pitch'}
            selected={hbp}
            tone={hbp ? undefined : 'muted'}
            onPress={() => setHbp(!hbp)}
          />
          {editing ? <ChoiceButton flex label="Save" tone="primary" onPress={() => onPick(current!, hbp)} /> : null}
        </View>
      ) : null}
    </Popup>
  );
}

// ---------------------------------------------------------------------------
// Strike follow-up
// ---------------------------------------------------------------------------

export type StrikeKind = 'C' | 'S' | 'F' | 'X';

export function StrikeResultPopup({
  pitchType,
  strikes,
  onPick,
  onClose,
}: {
  pitchType: PitchTypeCode;
  strikes: number;
  onPick: (r: StrikeKind) => void;
  onClose: () => void;
}) {
  return (
    <Popup title={`${pitchType}: what happened?`} subtitle={strikes === 2 ? 'Two strikes: a foul keeps the at-bat going.' : undefined} onClose={onClose}>
      <View style={styles.grid2}>
        <ChoiceButton testID="strike-C" label="Pitch taken" sub="Called strike (C)" onPress={() => onPick('C')} />
        <ChoiceButton testID="strike-S" label="Swing and miss" sub="Swinging strike (S)" onPress={() => onPick('S')} />
        <ChoiceButton testID="strike-F" label="Foul" sub="F" onPress={() => onPick('F')} />
        <ChoiceButton testID="strike-X" label="Ball in play" sub="X · ends the at-bat" tone="primary" onPress={() => onPick('X')} />
      </View>
    </Popup>
  );
}

// ---------------------------------------------------------------------------
// Ball in play
// ---------------------------------------------------------------------------

const BB_TYPES: BattedBallType[] = ['bunt', 'ground', 'line', 'fly'];

export function BattedBallTypePopup({ onPick, onClose }: { onPick: (t: BattedBallType) => void; onClose: () => void }) {
  return (
    <Popup title="Batted ball type" onClose={onClose}>
      <View style={styles.grid2}>
        {BB_TYPES.map((t) => (
          <ChoiceButton
            key={t}
            testID={`bb-${t}`}
            label={BATTED_BALL_LABELS[t]}
            sub={t === 'fly' ? 'arc' : t === 'line' ? 'solid line' : 'dashed line'}
            onPress={() => onPick(t)}
          />
        ))}
      </View>
    </Popup>
  );
}

const ALL_OUTCOMES: PAResult[] = ['1B', '2B', '3B', 'HR', 'GO', 'LO', 'FO', 'PO', 'SAC', 'SF', 'DP', 'E', 'FC'];

/** Outcomes that fit a batted ball type, listed first. */
export const LIKELY_OUTCOMES: Record<BattedBallType, PAResult[]> = {
  bunt: ['SAC', '1B', 'GO', 'FC', 'E', 'PO', 'DP'],
  ground: ['GO', '1B', 'FC', 'DP', 'E', '2B'],
  line: ['LO', '1B', '2B', '3B', 'HR', 'DP', 'E'],
  fly: ['FO', 'SF', '1B', '2B', '3B', 'HR', 'PO', 'E'],
};

export function OutcomePopup({
  battedBallType,
  initialNotation,
  onPick,
  onClose,
}: {
  battedBallType?: BattedBallType;
  initialNotation?: string;
  onPick: (r: PAResult, notation: string) => void;
  onClose: () => void;
}) {
  const [more, setMore] = useState(!battedBallType);
  const [notation, setNotation] = useState(initialNotation ?? '');
  const likely = battedBallType ? LIKELY_OUTCOMES[battedBallType] : ALL_OUTCOMES;
  const rest = ALL_OUTCOMES.filter((o) => !likely.includes(o));
  const btn = (o: PAResult) => (
    <ChoiceButton key={o} testID={`outcome-${o}`} label={PA_RESULT_SHORT[o]} sub={PA_RESULT_LABELS[o]} onPress={() => onPick(o, notation)} />
  );
  return (
    <Popup title="Outcome" subtitle={battedBallType ? BATTED_BALL_LABELS[battedBallType] : undefined} onClose={onClose} wide>
      <TextInput
        value={notation}
        onChangeText={setNotation}
        placeholder="Notation (optional), e.g. 6-3 or F8"
        style={styles.input}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <View style={styles.grid}>{likely.map(btn)}</View>
      {rest.length ? (
        more ? (
          <View style={[styles.grid, { marginTop: 8 }]}>{rest.map(btn)}</View>
        ) : (
          <Pressable onPress={() => setMore(true)} style={{ paddingVertical: 10 }}>
            <Text style={styles.link}>More outcomes…</Text>
          </Pressable>
        )
      ) : null}
    </Popup>
  );
}

// ---------------------------------------------------------------------------
// Other
// ---------------------------------------------------------------------------

export const OTHER_OUTCOMES: PAResult[] = ['IBB', 'CI', 'K_DROP', 'BI', 'OUT_ON_BASES'];

export function OtherPopup({ onPick, onClose }: { onPick: (r: PAResult) => void; onClose: () => void }) {
  return (
    <Popup title="Other outcome" onClose={onClose}>
      <View style={{ gap: 8 }}>
        {OTHER_OUTCOMES.map((o) => (
          <ChoiceButton
            key={o}
            testID={`other-${o}`}
            label={PA_RESULT_LABELS[o]}
            sub={o === 'OUT_ON_BASES' ? 'At-bat stops; same batter leads off next inning with a fresh count' : undefined}
            onPress={() => onPick(o)}
          />
        ))}
      </View>
    </Popup>
  );
}

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------

export interface NewPlayerInput {
  firstName: string;
  lastName: string;
  number?: string;
  bats?: Bats;
  throws?: Throws;
}

function Segmented<T extends string>({ options, value, onChange }: { options: T[]; value?: T; onChange: (v?: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {options.map((o) => (
        <Pressable key={o} onPress={() => onChange(value === o ? undefined : o)} style={[styles.seg, value === o && styles.segOn]}>
          <Text style={[styles.segText, value === o && { color: '#fff' }]}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function PlayerForm({
  initial,
  mode,
  submitLabel,
  onSubmit,
}: {
  initial?: Partial<NewPlayerInput>;
  mode: 'batter' | 'pitcher';
  submitLabel: string;
  onSubmit: (p: NewPlayerInput) => void;
}) {
  const [first, setFirst] = useState(initial?.firstName ?? '');
  const [last, setLast] = useState(initial?.lastName ?? '');
  const [num, setNum] = useState(initial?.number ?? '');
  const [bats, setBats] = useState<Bats | undefined>(initial?.bats);
  const [throws, setThrows] = useState<Throws | undefined>(initial?.throws);
  const ok = first.trim() || last.trim() || num.trim();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput style={[styles.input, { flex: 1, minWidth: 0 }]} placeholder="First name" value={first} onChangeText={setFirst} />
        <TextInput style={[styles.input, { flex: 1, minWidth: 0 }]} placeholder="Last name" value={last} onChangeText={setLast} />
        <TextInput style={[styles.input, { width: 64 }]} placeholder="#" value={num} onChangeText={setNum} keyboardType="number-pad" />
      </View>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
        <Text style={styles.small}>Bats</Text>
        <Segmented options={['L', 'R', 'S'] as Bats[]} value={bats} onChange={setBats} />
        <Text style={styles.small}>Throws</Text>
        <Segmented options={['L', 'R'] as Throws[]} value={throws} onChange={setThrows} />
      </View>
      <ChoiceButton
        label={submitLabel}
        tone={ok ? 'primary' : 'muted'}
        onPress={() => {
          if (!ok) return;
          onSubmit({ firstName: first.trim(), lastName: last.trim(), number: num.trim() || undefined, bats, throws });
        }}
      />
    </View>
  );
}

export function PlayerPickerPopup({
  title,
  subtitle,
  players,
  currentId,
  mode,
  onPick,
  onAdd,
  onClose,
  extra,
}: {
  title: string;
  subtitle?: string;
  players: Player[];
  currentId?: string;
  mode: 'batter' | 'pitcher';
  onPick: (p: Player) => void;
  onAdd: (p: NewPlayerInput) => void;
  onClose: () => void;
  extra?: ReactNode;
}) {
  const [adding, setAdding] = useState(players.length === 0);
  return (
    <Popup title={title} subtitle={subtitle} onClose={onClose} wide>
      {extra}
      {players.length ? (
        <ScrollView style={{ maxHeight: 260 }}>
          {players.map((p) => (
            <Pressable key={p.id} onPress={() => onPick(p)} style={[styles.row, p.id === currentId && { backgroundColor: Paper.highlight }]}>
              <Text style={styles.rowNum}>{p.number ? `#${p.number}` : ''}</Text>
              <Text style={styles.rowName}>{playerName(p) || 'Unnamed'}</Text>
              <Text style={styles.small}>{mode === 'pitcher' ? (p.throws ? `${p.throws}HP` : '') : p.bats ? `Bats ${p.bats}` : ''}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {adding ? (
        <View style={{ marginTop: 10 }}>
          <Text style={[styles.small, { marginBottom: 6 }]}>New player (saved to this team’s roster)</Text>
          <PlayerForm mode={mode} submitLabel="Add" onSubmit={onAdd} />
        </View>
      ) : (
        <Pressable onPress={() => setAdding(true)} style={{ paddingVertical: 10 }}>
          <Text style={styles.link}>+ Add a new player</Text>
        </Pressable>
      )}
    </Popup>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    width: '100%',
    maxWidth: 460,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  cardWide: { maxWidth: 620 },
  header: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '800', color: Paper.ink },
  subtitle: { fontSize: 13, color: '#666', marginTop: 2 },
  close: { fontSize: 20, color: '#666', paddingLeft: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    minWidth: 92,
    flexGrow: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Paper.ink,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  choicePrimary: { backgroundColor: Colors.light.accent, borderColor: Colors.light.accent },
  choiceDanger: { backgroundColor: Colors.light.danger, borderColor: Colors.light.danger },
  choiceMuted: { borderColor: '#bbb' },
  choiceSelected: { backgroundColor: Paper.highlight, borderColor: '#c99400' },
  choiceText: { fontSize: 17, fontWeight: '800', color: Paper.ink },
  choiceSub: { fontSize: 11, color: '#666', marginTop: 2, textAlign: 'center' },
  input: { borderWidth: 1, borderColor: '#bbb', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 16, marginBottom: 10 },
  link: { color: Colors.light.accent, fontWeight: '700', fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#ccc', gap: 10 },
  rowNum: { width: 40, fontWeight: '700', color: '#444' },
  rowName: { flex: 1, fontSize: 16, fontWeight: '600' },
  small: { fontSize: 13, color: '#555' },
  seg: { borderWidth: 1, borderColor: '#999', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 6 },
  segOn: { backgroundColor: Paper.ink, borderColor: Paper.ink },
  segText: { fontWeight: '700' },
});
