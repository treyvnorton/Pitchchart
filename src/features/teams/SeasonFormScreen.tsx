/**
 * Add or edit a season. A new season can copy a roster forward (spec: starting
 * a new season copies the active roster forward so returning players keep
 * their records).
 */
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useRecord } from '@/data/store';
import type { Id } from '@/data/types';
import { confirm, notify } from '@/features/common/confirm';
import { isISODate } from '@/features/common/format';
import { Button, ButtonRow, Field, Screen, ToggleRow, palette, styles as ui } from '@/features/common/ui';
import {
  DEFAULT_INNINGS,
  canDeleteSeason,
  createSeason,
  deleteSeason,
  suggestSeasonName,
  updateSeason,
} from './actions';
import { InningsInput, SeasonPicker } from './components';
import { useActiveSeason, useSeasons } from './hooks';

export function SeasonFormScreen({ seasonId }: { seasonId?: Id }) {
  const existing = useRecord('seasons', seasonId);
  const seasons = useSeasons();
  const active = useActiveSeason();
  const [name, setName] = useState(existing?.name ?? suggestSeasonName());
  const [startDate, setStart] = useState(existing?.startDate ?? '');
  const [endDate, setEnd] = useState(existing?.endDate ?? '');
  const [copyFrom, setCopyFrom] = useState<Id | null>(active?.id ?? null);
  const [makeActive, setMakeActive] = useState(true);
  // A new season starts from the last season's length, so it is set once per team.
  const [innings, setInnings] = useState(
    existing?.inningsPerGame ?? active?.inningsPerGame ?? DEFAULT_INNINGS,
  );

  const save = () => {
    if (!name.trim()) return notify('Name needed', 'For example "Spring 2027".');
    if (startDate && !isISODate(startDate)) return notify('Check the start date', 'Use YYYY-MM-DD.');
    if (endDate && !isISODate(endDate)) return notify('Check the end date', 'Use YYYY-MM-DD.');
    if (startDate && endDate && endDate < startDate) return notify('Check the dates', 'The end date is before the start date.');
    if (existing) {
      updateSeason(existing.id, { name, startDate, endDate, inningsPerGame: innings });
      router.back();
    } else {
      const s = createSeason(
        { name, startDate, endDate, inningsPerGame: innings },
        { copyFromSeasonId: seasons.length ? copyFrom : 'all', makeActive },
      );
      router.replace(`/season/${s.id}`);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Edit season' : 'New season' }} />
      <Field label="Season name" value={name} onChangeText={setName} testID="season-name" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Start date (optional)" value={startDate} onChangeText={setStart} placeholder="YYYY-MM-DD" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="End date (optional)" value={endDate} onChangeText={setEnd} placeholder="YYYY-MM-DD" />
        </View>
      </View>
      <InningsInput
        label="Innings per game"
        value={innings}
        onChange={setInnings}
        hint={
          existing
            ? 'New games use this. Changing it also updates this season’s games that haven’t started.'
            : 'New games in this season use this. A single game can still be changed.'
        }
      />
      {!existing ? (
        <>
          {seasons.length ? (
            <>
              <Text style={ui.label}>Copy roster from</Text>
              <SeasonPicker seasons={seasons} value={copyFrom} onChange={setCopyFrom} allowAll={false} />
              <Button label="Start with an empty roster" small kind="ghost" onPress={() => setCopyFrom(null)} />
              <Text style={[ui.hint, { marginBottom: 14 }]}>
                {copyFrom
                  ? 'Active players on that roster come forward with the same numbers and keep their stats. Change anyone later in Roster.'
                  : 'No one is copied. Add returning players from the Roster tab; they keep their stats.'}
              </Text>
            </>
          ) : (
            <Text style={[ui.hint, { marginBottom: 14 }]}>Every active player on your roster is added to this first season.</Text>
          )}
          <ToggleRow
            label="Make this the active season"
            hint="New games and new players go to the active season."
            value={makeActive}
            onChange={setMakeActive}
          />
        </>
      ) : null}
      <ButtonRow>
        <Button label={existing ? 'Save' : 'Create season'} onPress={save} testID="save-season" />
        <Button label="Cancel" kind="secondary" onPress={() => router.back()} />
      </ButtonRow>
      {existing ? (
        <View style={{ marginTop: 24 }}>
          {canDeleteSeason(existing.id) ? (
            <Button
              label="Delete season"
              kind="danger"
              onPress={() =>
                confirm('Delete season?', 'It has no games. Players stay on the team; only this season’s roster list is removed.', () => {
                  deleteSeason(existing.id);
                  router.dismissTo('/settings');
                }, { yesLabel: 'Delete', destructive: true })
              }
            />
          ) : (
            <Text style={{ color: palette.inkSoft, fontSize: 13 }}>A season with games can’t be deleted.</Text>
          )}
        </View>
      ) : null}
    </Screen>
  );
}
