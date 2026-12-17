/**
 * Schedule a game or edit one: opponent (pick a saved one or add a new one on
 * the spot), date, time, home or away, location, innings, season.
 */
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRecord } from '@/data/store';
import type { HomeAway, Id } from '@/data/types';
import { confirm, notify } from '@/features/common/confirm';
import { isISODate, normalizeTime, todayISO } from '@/features/common/format';
import { Button, ButtonRow, Field, Screen, Segmented, palette, styles as ui } from '@/features/common/ui';
import {
  DEFAULT_INNINGS,
  canDeleteGame,
  createOpponent,
  deleteGame,
  scheduleGame,
  updateGame,
} from '@/features/teams/actions';
import { InningsInput, SeasonPicker } from '@/features/teams/components';
import { useActiveSeason, useOpponents, useSeasons } from '@/features/teams/hooks';
import { OpponentChooser, resolveChoice, useOpponentSummaries } from '@/features/teams/OpponentChooser';
import { seasonForDate } from './logic';

function to12h(hhmm?: string) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export function GameFormScreen({
  gameId,
  seasonId: seasonParam,
  opponentId: opponentParam,
}: {
  gameId?: Id;
  seasonId?: Id;
  opponentId?: Id;
}) {
  const existing = useRecord('games', gameId);
  const opponents = useOpponents();
  const seasons = useSeasons();
  const active = useActiveSeason();

  const [opponentId, setOpponentId] = useState<Id | undefined>(existing?.opponentId ?? opponentParam);
  const [oppQuery, setOppQuery] = useState(
    opponents.find((o) => o.id === (existing?.opponentId ?? opponentParam))?.name ?? '',
  );
  const summaries = useOpponentSummaries();
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const [time, setTime] = useState(to12h(existing?.time));
  const [homeAway, setHomeAway] = useState<HomeAway>(existing?.homeAway ?? 'home');
  const [location, setLocation] = useState(existing?.location ?? '');
  
  const [seasonId, setSeasonId] = useState<Id | null>(
    existing?.seasonId ?? seasonParam ?? active?.id ?? null,
  );
  const [seasonTouched, setSeasonTouched] = useState(!!existing || !!seasonParam);
  const seasonInnings = (id: Id | null) => seasons.find((s) => s.id === id)?.inningsPerGame ?? DEFAULT_INNINGS;
  const [innings, setInnings] = useState<number>(existing?.inningsScheduled ?? seasonInnings(seasonId));
  // Innings follow the season until the coach changes them for this game.
  const [inningsTouched, setInningsTouched] = useState(!!existing);
  const pickSeason = (id: Id | null) => {
    setSeasonId(id);
    if (!inningsTouched) setInnings(seasonInnings(id));
  };
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const onDate = (v: string) => {
    setDate(v);
    // Follow the date into the matching season unless the coach picked one.
    if (!seasonTouched && isISODate(v)) {
      const s = seasonForDate(seasons, v);
      if (s) pickSeason(s.id);
    }
  };

  const save = () => {
    if (!isISODate(date)) return notify('Check the date', 'Use the format YYYY-MM-DD, for example 2027-03-14.');
    const t = normalizeTime(time);
    if (t === null) return notify('Check the time', 'Use a time like 4:30 PM, or leave it blank.');
    const choice = resolveChoice(summaries, oppQuery, opponentId);
    if (!choice.opponentId && !choice.newName)
      return notify('Opponent needed', 'Pick a saved opponent or type a new name.');
    // A rematch reuses the saved team, so its roster and stats carry over.
    const oppId = choice.opponentId ?? createOpponent({ name: choice.newName! }).id;
    const input = {
      opponentId: oppId,
      date,
      time: t || undefined,
      homeAway,
      location,
      inningsScheduled: innings,
      seasonId: seasonId ?? undefined,
      notes,
    };
    if (existing) {
      updateGame(existing.id, input);
      router.back();
    } else {
      const g = scheduleGame(input);
      router.replace(`/schedule/${g.id}`);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Edit game' : 'Schedule game' }} />
      <Text style={st.section}>Who are you playing?</Text>
      <OpponentChooser
        query={oppQuery}
        onQuery={setOppQuery}
        picked={opponentId}
        onPick={setOpponentId}
        autoFocus={!existing && !opponentParam}
      />
      <View style={{ height: 12 }} />
      <Segmented
        label="We are"
        value={homeAway}
        onChange={setHomeAway}
        options={[
          { value: 'home', label: 'Home' },
          { value: 'away', label: 'Away' },
        ]}
      />
      <Field label="Date" value={date} onChangeText={onDate} placeholder="YYYY-MM-DD" hint="YYYY-MM-DD" />
      <Field label="Start time (optional)" value={time} onChangeText={setTime} placeholder="4:30 PM" />
      <Field label="Location (optional)" value={location} onChangeText={setLocation} placeholder="Field name" />
      <InningsInput
        label="Innings"
        value={innings}
        onChange={(n) => {
          setInningsTouched(true);
          setInnings(n);
        }}
        hint={
          innings === seasonInnings(seasonId)
            ? 'From the season setting.'
            : `The season is set to ${seasonInnings(seasonId)}; this game is different.`
        }
      />
      {seasons.length ? (
        <>
          <Text style={ui.label}>Season</Text>
          <SeasonPicker
            seasons={seasons}
            value={seasonId}
            allowAll={false}
            onChange={(id) => {
              setSeasonTouched(true);
              pickSeason(id);
            }}
          />
        </>
      ) : (
        <Pressable onPress={() => router.push('/season/edit')}>
          <Text style={[ui.hint, { marginBottom: 14 }]}>
            No seasons yet. The game will be saved without one. Tap to add a season.
          </Text>
        </Pressable>
      )}
      <Field label="Notes (optional)" value={notes} onChangeText={setNotes} multiline />
      <ButtonRow>
        <Button label={existing ? 'Save' : 'Add to schedule'} onPress={save} testID="save-game" />
        <Button label="Cancel" kind="secondary" onPress={() => router.back()} />
      </ButtonRow>
      {existing && canDeleteGame(existing.id) ? (
        <View style={{ marginTop: 24 }}>
          <Button
            label="Delete game"
            kind="danger"
            onPress={() =>
              confirm('Delete game?', 'This removes the game from the schedule. Nothing has been charted yet.', () => {
                deleteGame(existing.id);
                router.dismissTo('/');
              }, { yesLabel: 'Delete', destructive: true })
            }
          />
        </View>
      ) : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  section: { fontSize: 17, fontWeight: '700', color: palette.ink, marginBottom: 10 },
});
