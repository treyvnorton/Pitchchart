/**
 * Quick start, with the opponent chosen first so a rematch uses the saved
 * team: their roster, their last batting order, and stats that add up across
 * games. Our last lineup is reused too; empty spots become placeholders.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ensureOurTeam, todayDate } from '@/data/repo';
import { getTable } from '@/data/store';
import type { Game, Id } from '@/data/types';
import { notify } from '@/features/common/confirm';
import { Button, ButtonRow, palette } from '@/features/common/ui';
import { createGame } from '@/features/game/setup';
import { createOpponent } from '@/features/teams/actions';
import { OpponentChooser, resolveChoice, useOpponentSummaries, type OpponentChoice } from '@/features/teams/OpponentChooser';
import { quickStartLineups } from '@/features/teams/opponentLogic';

/** Create an in-progress game against the chosen opponent, with last lineups filled in. */
export function quickStartVs(choice: OpponentChoice): Game {
  const us = ensureOurTeam();
  const opponentId = choice.opponentId ?? createOpponent({ name: choice.newName ?? 'Opponent' }).id;
  const date = todayDate();
  const args = [getTable('games'), getTable('lineupSlots'), getTable('pitchingAppearances'), getTable('players')] as const;
  const ours = quickStartLineups(...args, us.id, date);
  const theirs = quickStartLineups(...args, opponentId, date);
  return createGame({
    opponentId,
    date,
    ourLineup: ours.lineup,
    ourStartingPitcherId: ours.pitcherId,
    theirLineup: theirs.lineup,
    theirStartingPitcherId: theirs.pitcherId,
  });
}

export function QuickStartSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Id | undefined>();
  const summaries = useOpponentSummaries();

  const start = () => {
    const choice = resolveChoice(summaries, query, picked);
    if (!choice.opponentId && !choice.newName) return notify('Opponent needed', 'Pick a saved opponent or type a new name.');
    const g = quickStartVs(choice);
    setQuery('');
    setPicked(undefined);
    onClose();
    router.push(`/game/${g.id}`);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.paper }}>
        <View style={st.header}>
          <Text style={st.title}>Quick start</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={st.close}>Cancel</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <Text style={st.lead}>Who are you playing? Today, home, with each team’s last lineup.</Text>
          <OpponentChooser query={query} onQuery={setQuery} picked={picked} onPick={setPicked} autoFocus />
          <ButtonRow>
            <Button label="Start charting" onPress={start} testID="quick-start-go" />
          </ButtonRow>
        </ScrollView>
      </SafeAreaView>
    </Modal>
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
  lead: { fontSize: 14, color: palette.inkSoft, marginBottom: 12 },
});
