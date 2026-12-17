/**
 * Pick who we're playing: one box to search saved opponents or type a new
 * name. Saved opponents (most recent first) show how many players are saved
 * and our record against them, so it's clear their roster and stats carry over.
 */
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSettings, useTable } from '@/data/store';
import type { Id } from '@/data/types';
import { formatDay } from '@/features/common/format';
import { Card, Field, palette } from '@/features/common/ui';
import { formatRecord } from '@/features/schedule/logic';
import { exactOpponent, filterOpponents, opponentSummaries, type OpponentSummary } from './opponentLogic';

export interface OpponentChoice {
  /** A saved opponent… */
  opponentId?: Id;
  /** …or the name of a new one. */
  newName?: string;
}

export function useOpponentSummaries(): OpponentSummary[] {
  const teams = useTable('teams');
  const games = useTable('games');
  const players = useTable('players');
  const { scoreboards } = useSettings();
  return useMemo(() => opponentSummaries(teams, games, players, scoreboards), [teams, games, players, scoreboards]);
}

/** Resolve what to save: a typed name matching a saved team uses that team. */
export function resolveChoice(list: OpponentSummary[], query: string, picked?: Id): OpponentChoice {
  if (picked) return { opponentId: picked };
  const exact = exactOpponent(list, query);
  if (exact) return { opponentId: exact.team.id };
  return query.trim() ? { newName: query.trim() } : {};
}

export function OpponentChooser({
  query,
  onQuery,
  picked,
  onPick,
  autoFocus,
  max = 8,
}: {
  query: string;
  onQuery: (q: string) => void;
  picked?: Id;
  onPick: (id: Id | undefined) => void;
  autoFocus?: boolean;
  max?: number;
}) {
  const all = useOpponentSummaries();
  const shown = useMemo(() => filterOpponents(all, query).slice(0, max), [all, query, max]);
  const exact = exactOpponent(all, query);
  const pickedSummary = all.find((o) => o.team.id === picked);
  const typed = query.trim();

  return (
    <View>
      <Field
        label={all.length ? 'Search saved opponents or type a new one' : 'Opponent name'}
        value={query}
        onChangeText={(t) => {
          onQuery(t);
          if (picked && t !== pickedSummary?.team.name) onPick(undefined);
        }}
        placeholder={all.length ? 'e.g. Central High' : 'e.g. Central High'}
        autoFocus={autoFocus}
        autoCapitalize="words"
        testID="opponent-query"
      />
      {shown.length ? (
        <Card style={{ marginBottom: 8 }}>
          {shown.map((o, i) => {
            const on = o.team.id === picked || (!picked && o.team.id === exact?.team.id);
            return (
              <Pressable
                key={o.team.id}
                testID={`opponent-${o.team.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  onPick(o.team.id);
                  onQuery(o.team.name);
                }}
                style={[st.row, i < shown.length - 1 && st.divider, on && st.rowOn]}>
                <View style={{ flex: 1 }}>
                  <Text style={st.name}>{o.team.name}</Text>
                  <Text style={st.sub}>
                    {[
                      `${o.players} player${o.players === 1 ? '' : 's'} saved`,
                      o.record.played ? `Record vs ${formatRecord(o.record)}` : o.games ? `${o.games} game${o.games === 1 ? '' : 's'}` : 'Not played yet',
                      o.lastDate ? `Last ${formatDay(o.lastDate)}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                {on ? <Text style={st.check}>✓</Text> : null}
              </Pressable>
            );
          })}
        </Card>
      ) : null}
      {typed && !exact && !picked ? (
        <View style={st.newBox} testID="opponent-new">
          <Text style={st.newText}>
            “{typed}” will be added as a new opponent. Their roster starts empty and is saved for every rematch.
          </Text>
        </View>
      ) : null}
      {pickedSummary || exact ? (
        <Text style={st.hint}>
          {(pickedSummary ?? exact)!.team.name}’s saved roster and last batting order load in pre-game setup, and stats add
          to every game against them.
        </Text>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 4 },
  rowOn: { backgroundColor: palette.accentSoft, borderRadius: 8 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  name: { fontSize: 16, fontWeight: '600', color: palette.ink },
  sub: { fontSize: 13, color: palette.inkSoft, marginTop: 2 },
  check: { fontSize: 18, fontWeight: '700', color: palette.accent, marginLeft: 8 },
  newBox: { backgroundColor: palette.liveSoft, borderRadius: 10, padding: 10, marginBottom: 8 },
  newText: { color: palette.live, fontSize: 13, fontWeight: '600' },
  hint: { fontSize: 12, color: palette.inkSoft, marginBottom: 8 },
});
