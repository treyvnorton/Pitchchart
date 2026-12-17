/**
 * Full-screen modal list for picking a player from a roster, with search and
 * a quick "add new player" form (for a new face on an opponent's roster).
 */
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Bats, Id, Player, Position, Throws } from '@/data/types';
import { POSITIONS } from '@/features/common/format';
import { Button, ButtonRow, Card, Chips, Field, Segmented, palette } from '@/features/common/ui';
import { PlayerRow } from '@/features/teams/components';
import type { RosterRow } from './logic';

export interface QuickPlayer {
  firstName: string;
  lastName: string;
  number?: string;
  bats?: Bats;
  throws?: Throws;
  positions: Position[];
}

export function PlayerPicker({
  visible,
  title,
  rows,
  usedIds,
  onPick,
  onClear,
  onAdd,
  onClose,
}: {
  visible: boolean;
  title: string;
  rows: RosterRow[];
  /** Players already placed elsewhere (shown dimmed, still pickable). */
  usedIds?: Set<Id>;
  onPick: (p: Player) => void;
  onClear?: () => void;
  /** Create a player and pick them. */
  onAdd?: (p: QuickPlayer) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter(
      (r) =>
        r.number === s ||
        `${r.player.firstName} ${r.player.lastName}`.toLowerCase().includes(s),
    );
  }, [rows, q]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.paper }}>
        <View style={st.header}>
          <Text style={st.title}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={st.close}>Close</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          {adding && onAdd ? (
            <QuickAdd
              onCancel={() => setAdding(false)}
              onSave={(p) => {
                onAdd(p);
                setAdding(false);
              }}
            />
          ) : (
            <>
              <Field label="Search by name or number" value={q} onChangeText={setQ} placeholder="e.g. 12 or Smith" />
              <ButtonRow>
                {onAdd ? <Button label="+ New player" small onPress={() => setAdding(true)} /> : null}
                {onClear ? <Button label="Leave empty" small kind="secondary" onPress={onClear} /> : null}
              </ButtonRow>
              <Card style={{ marginTop: 12 }}>
                {shown.map((r, i) => (
                  <PlayerRow
                    key={r.player.id}
                    row={r}
                    last={i === shown.length - 1}
                    onPress={() => onPick(r.player)}
                    right={usedIds?.has(r.player.id) ? <Text style={st.used}>In lineup</Text> : undefined}
                  />
                ))}
                {shown.length === 0 ? (
                  <Text style={{ paddingVertical: 16, color: palette.inkSoft }}>
                    {rows.length ? 'No match.' : 'No players on this roster yet.'}
                  </Text>
                ) : null}
              </Card>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function QuickAdd({ onSave, onCancel }: { onSave: (p: QuickPlayer) => void; onCancel: () => void }) {
  const [number, setNumber] = useState('');
  const [firstName, setFirst] = useState('');
  const [lastName, setLast] = useState('');
  const [bats, setBats] = useState<Bats | ''>('');
  const [throws, setThrows] = useState<Throws | ''>('');
  const [positions, setPositions] = useState<Position[]>([]);
  const ok = lastName.trim() || firstName.trim() || number.trim();
  return (
    <>
      <Field label="Number" value={number} onChangeText={setNumber} keyboardType="number-pad" autoFocus />
      <Field label="First name" value={firstName} onChangeText={setFirst} />
      <Field label="Last name" value={lastName} onChangeText={setLast} />
      <Segmented
        label="Bats"
        value={bats}
        onChange={setBats}
        options={[
          { value: '', label: '?' },
          { value: 'R', label: 'R' },
          { value: 'L', label: 'L' },
          { value: 'S', label: 'S' },
        ]}
      />
      <Segmented
        label="Throws"
        value={throws}
        onChange={setThrows}
        options={[
          { value: '', label: '?' },
          { value: 'R', label: 'R' },
          { value: 'L', label: 'L' },
        ]}
      />
      <Chips label="Positions" values={positions} options={POSITIONS} onChange={(v) => setPositions(v as Position[])} />
      <ButtonRow>
        <Button
          label="Add player"
          disabled={!ok}
          onPress={() =>
            onSave({
              firstName: firstName.trim(),
              lastName: lastName.trim() || (number.trim() ? `#${number.trim()}` : ''),
              number: number.trim() || undefined,
              bats: bats || undefined,
              throws: throws || undefined,
              positions,
            })
          }
        />
        <Button label="Cancel" kind="secondary" onPress={onCancel} />
      </ButtonRow>
    </>
  );
}

const st = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  title: { fontSize: 18, fontWeight: '700', color: palette.ink },
  close: { fontSize: 16, color: palette.accent, fontWeight: '600' },
  used: { fontSize: 12, color: palette.inkSoft },
});
