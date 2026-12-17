/** Add an opponent, or edit any team's name, short name and notes. */
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useRecord, useTable } from '@/data/store';
import type { Id } from '@/data/types';
import { confirm, notify } from '@/features/common/confirm';
import { Button, ButtonRow, Field, Screen } from '@/features/common/ui';
import { canDeleteOpponent, createOpponent, defaultShortName, deleteOpponent, updateTeam } from './actions';

export function TeamFormScreen({ teamId }: { teamId?: Id }) {
  const existing = useRecord('teams', teamId);
  const teams = useTable('teams');
  const [name, setName] = useState(existing?.name ?? '');
  const [shortName, setShort] = useState(existing?.shortName ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const save = () => {
    if (!name.trim()) return notify('Name needed', 'Enter the team name.');
    const dupe = teams.find((t) => t.id !== teamId && t.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (dupe) return notify('Already added', `${dupe.name} is already in your list.`);
    if (existing) {
      updateTeam(existing.id, { name, shortName, notes });
      router.back();
    } else {
      const t = createOpponent({ name, shortName, notes });
      router.replace(`/team/${t.id}`);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? (existing.isOurs ? 'Edit our team' : 'Edit opponent') : 'Add opponent' }} />
      <Field label="Team name" value={name} onChangeText={setName} autoFocus={!existing} autoCapitalize="words" testID="team-name" />
      <Field
        label="Short name"
        value={shortName}
        onChangeText={setShort}
        placeholder={name ? defaultShortName(name) : 'e.g. CHS'}
        maxLength={6}
        autoCapitalize="characters"
        hint="Shown on the chart and scoreboard. Left blank, it is made from the name."
      />
      <Field label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Coach, conference, field notes…" />
      <ButtonRow>
        <Button label={existing ? 'Save' : 'Add opponent'} onPress={save} testID="save-team" />
        <Button label="Cancel" kind="secondary" onPress={() => router.back()} />
      </ButtonRow>
      {existing && !existing.isOurs && canDeleteOpponent(existing.id) ? (
        <View style={{ marginTop: 24 }}>
          <Button
            label="Delete opponent"
            kind="danger"
            onPress={() =>
              confirm('Delete opponent?', 'No games have been scheduled against them. Their saved roster is removed too.', () => {
                deleteOpponent(existing.id);
                router.dismissTo('/opponents');
              }, { yesLabel: 'Delete', destructive: true })
            }
          />
        </View>
      ) : null}
    </Screen>
  );
}
