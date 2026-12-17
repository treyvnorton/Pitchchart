/** Add or edit a player (ours or an opponent's). */
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { playerName } from '@/data/repo';
import { useRecord, useTable } from '@/data/store';
import type { Bats, Id, Position, Throws } from '@/data/types';
import { confirm, notify } from '@/features/common/confirm';
import { POSITIONS } from '@/features/common/format';
import { Button, ButtonRow, Card, Chips, Field, ListRow, Screen, Segmented, palette } from '@/features/common/ui';
import { addPlayer, deleteOrDeactivatePlayer, playerHasGameData, updatePlayer } from '@/features/teams/actions';
import { numberConflict, possibleMatches, rosterRows } from './logic';

export function PlayerFormScreen({ playerId, teamId: teamParam, seasonId }: { playerId?: Id; teamId?: Id; seasonId?: Id }) {
  const existing = useRecord('players', playerId);
  const teamId = existing?.teamId ?? teamParam;
  const team = useRecord('teams', teamId);
  const players = useTable('players');
  const entries = useTable('rosterEntries');

  const [firstName, setFirst] = useState(existing?.firstName ?? '');
  const [lastName, setLast] = useState(existing?.lastName ?? '');
  const [number, setNumber] = useState(existing?.number ?? '');
  const [bats, setBats] = useState<Bats | ''>(existing?.bats ?? '');
  const [throws, setThrows] = useState<Throws | ''>(existing?.throws ?? '');
  const [positions, setPositions] = useState<Position[]>(existing?.positions ?? []);
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const matches = useMemo(
    () => (teamId && !existing ? possibleMatches(players, teamId, { firstName, lastName, number }) : []),
    [players, teamId, existing, firstName, lastName, number],
  );
  const conflict = useMemo(() => {
    if (!teamId) return undefined;
    const rows = rosterRows(players, entries, teamId, seasonId ?? null);
    return numberConflict(rows, number, existing?.id);
  }, [players, entries, teamId, seasonId, number, existing]);

  if (!teamId || !team) {
    return (
      <Screen>
        <Text>Team not found.</Text>
      </Screen>
    );
  }

  const save = () => {
    if (!firstName.trim() && !lastName.trim()) return notify('Name needed', 'Enter at least a first or last name.');
    const input = {
      firstName,
      lastName,
      number,
      bats: bats || undefined,
      throws: throws || undefined,
      positions,
      notes,
    };
    if (existing) updatePlayer(existing.id, input, seasonId ?? null);
    else addPlayer(teamId, input, seasonId);
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Edit player' : `Add player · ${team.shortName || team.name}` }} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ width: 90 }}>
          <Field label="Number" value={number} onChangeText={setNumber} keyboardType="number-pad" maxLength={3} testID="player-number" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="First name" value={firstName} onChangeText={setFirst} autoFocus={!existing} autoCapitalize="words" testID="player-first" />
        </View>
      </View>
      <Field label="Last name" value={lastName} onChangeText={setLast} autoCapitalize="words" testID="player-last" />
      {conflict ? (
        <Text style={{ color: palette.live, marginTop: -8, marginBottom: 12 }}>
          #{number} is already worn by {playerName(conflict)}.
        </Text>
      ) : null}
      {matches.length ? (
        <Card style={{ marginBottom: 14, borderColor: palette.live }}>
          <Text style={{ paddingTop: 10, fontWeight: '700', color: palette.live }}>Already on this roster?</Text>
          <Text style={{ fontSize: 13, color: palette.inkSoft }}>
            If this is the same person (for example with a new number), edit them instead so their stats stay together.
          </Text>
          {matches.slice(0, 4).map((m, i) => (
            <ListRow
              key={m.id}
              last={i === Math.min(matches.length, 4) - 1}
              title={`${m.number ? `#${m.number} ` : ''}${playerName(m)}`}
              subtitle={m.active ? undefined : 'Inactive'}
              onPress={() => router.replace({ pathname: '/player/edit', params: { id: m.id, ...(seasonId ? { seasonId } : {}) } })}
            />
          ))}
        </Card>
      ) : null}
      <Segmented
        label="Bats"
        value={bats}
        onChange={setBats}
        options={[
          { value: '', label: 'Unknown' },
          { value: 'R', label: 'Right' },
          { value: 'L', label: 'Left' },
          { value: 'S', label: 'Switch' },
        ]}
      />
      <Segmented
        label="Throws"
        value={throws}
        onChange={setThrows}
        options={[
          { value: '', label: 'Unknown' },
          { value: 'R', label: 'Right' },
          { value: 'L', label: 'Left' },
        ]}
      />
      <Chips label="Positions" values={positions} options={POSITIONS} onChange={(v) => setPositions(v as Position[])} />
      <Field label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Scouting notes, injuries, etc." />
      <ButtonRow>
        <Button label={existing ? 'Save' : 'Add player'} onPress={save} testID="save-player" />
        <Button label="Cancel" kind="secondary" onPress={() => router.back()} />
      </ButtonRow>
      {existing ? (
        <View style={{ marginTop: 24 }}>
          <Button
            label={playerHasGameData(existing.id) ? 'Deactivate player' : 'Delete player'}
            kind="danger"
            onPress={() =>
              playerHasGameData(existing.id)
                ? confirm('Deactivate player?', 'They have charted games, so they are kept with their stats and hidden from rosters and lineups. You can turn them back on any time.', () => {
                    deleteOrDeactivatePlayer(existing.id);
                    router.back();
                  })
                : confirm('Delete player?', 'They have no charted games. This removes them from every season.', () => {
                    deleteOrDeactivatePlayer(existing.id);
                    router.dismiss(2);
                  }, { yesLabel: 'Delete', destructive: true })
            }
          />
        </View>
      ) : null}
    </Screen>
  );
}
