/**
 * The filter controls shared by every report: a season row (all seasons by
 * default, tap to narrow to one or several) and a "Filters" sheet with the
 * situational splits from the spec.
 */
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { PITCH_TYPE_CODES } from '@/data/pitchTypes';
import type { Id } from '@/data/types';
import { ALL_COUNTS, type CountKey, type DerivedData } from '@/stats/derive';
import {
  COUNT_GROUP_LABELS,
  type CountGroup,
  describeFilters,
  GAME_TYPE_LABELS,
  type GameTypeFilter,
  type RunnersFilter,
  type ScoreFilter,
  type StatFilters,
} from '@/stats/filters';

import { Chip } from './ui';

function toggle<T>(list: T[] | undefined, v: T): T[] {
  const cur = list ?? [];
  return cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
}

function activeCount(f: StatFilters): number {
  const keys: (keyof StatFilters)[] = [
    'opponentTeamIds', 'counts', 'countGroups', 'pitchTypes', 'lineupSpots', 'runners', 'outs',
    'score', 'batterSides', 'pitcherHands', 'innings', 'timesThrough', 'gameIds',
  ];
  return keys.filter((k) => {
    const v = f[k];
    return Array.isArray(v) && v.length > 0;
  }).length;
}

const RUNNER_OPTIONS: { value: Exclude<RunnersFilter, object>; label: string }[] = [
  { value: 'empty', label: 'Bases empty' },
  { value: 'men_on', label: 'Men on' },
  { value: 'on1', label: 'Runner on 1st' },
  { value: 'risp', label: 'RISP' },
  { value: 'loaded', label: 'Bases loaded' },
];

const SCORE_OPTIONS: { value: Exclude<ScoreFilter, object>; label: string }[] = [
  { value: 'ahead', label: 'Ahead' },
  { value: 'tied', label: 'Tied' },
  { value: 'behind', label: 'Behind' },
];

export function FilterBar({
  d,
  filters,
  onChange,
  teamId,
  showOpponent = true,
}: {
  d: DerivedData;
  filters: StatFilters;
  onChange: (f: StatFilters) => void;
  /** The team whose stats are shown; opponents list is the other teams it played. */
  teamId?: Id;
  showOpponent?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const seasons = useMemo(() => {
    const used = new Set(d.data.games.map((g) => g.seasonId));
    return [...d.data.seasons]
      .filter((s) => used.has(s.id))
      .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));
  }, [d]);
  const opponents = useMemo(() => {
    const focus = teamId ?? d.ourTeamId;
    const ids = new Set<Id>();
    for (const g of d.data.games) {
      if (g.gameType === 'scrimmage') continue;
      if (g.teamId === focus) ids.add(g.opponentId);
      else if (g.opponentId === focus) ids.add(g.teamId);
    }
    return [...ids].map((id) => d.teamsById.get(id)).filter((t) => !!t);
  }, [d, teamId]);

  const n = activeCount(filters);
  // The season and game type are already on the chips; the line below spells out the rest.
  const summary = describeFilters(filters, d).slice(filters.gameType ? 2 : 1).join(' · ');
  const typeOptions: { value: GameTypeFilter | undefined; label: string }[] = [
    { value: undefined, label: GAME_TYPE_LABELS.all },
    { value: 'game', label: GAME_TYPE_LABELS.game },
    { value: 'scrimmage', label: GAME_TYPE_LABELS.scrimmage },
  ];

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.row}>
        <Chip
          label={`${GAME_TYPE_LABELS[filters.gameType ?? 'all']} ▾`}
          on={!!filters.gameType}
          onPress={() => setTypeOpen(true)}
        />
        <Chip
          label="All seasons"
          on={!filters.seasonIds?.length}
          onPress={() => onChange({ ...filters, seasonIds: [] })}
        />
        {seasons.map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            on={!!filters.seasonIds?.includes(s.id)}
            onPress={() => onChange({ ...filters, seasonIds: toggle(filters.seasonIds, s.id) })}
          />
        ))}
        <Chip label={n ? `Filters (${n})` : 'Filters'} on={n > 0} onPress={() => setOpen(true)} />
      </ScrollView>
      {summary ? (
        <Pressable onPress={() => setOpen(true)}>
          <Text style={st.summary} numberOfLines={2}>
            {summary}
          </Text>
        </Pressable>
      ) : null}

      <Modal visible={typeOpen} transparent animationType="fade" onRequestClose={() => setTypeOpen(false)}>
        <Pressable style={st.menuBackdrop} onPress={() => setTypeOpen(false)}>
          <View style={st.menu}>
            <Text style={st.menuTitle}>Game type</Text>
            {typeOptions.map((o) => {
              const on = filters.gameType === o.value;
              return (
                <Pressable
                  key={o.label}
                  testID={`game-type-${o.value ?? 'all'}`}
                  style={st.menuItem}
                  onPress={() => {
                    onChange({ ...filters, gameType: o.value });
                    setTypeOpen(false);
                  }}
                >
                  <Text style={[st.menuText, on && st.menuTextOn]}>
                    {on ? '✓ ' : ''}
                    {o.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <View style={st.header}>
            <Pressable onPress={() => onChange({ seasonIds: filters.seasonIds, gameType: filters.gameType })}>
              <Text style={st.headerBtn}>Reset</Text>
            </Pressable>
            <Text style={st.headerTitle}>Filters</Text>
            <Pressable onPress={() => setOpen(false)}>
              <Text style={[st.headerBtn, { fontWeight: '700' }]}>Done</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
            {showOpponent && opponents.length > 0 && (
              <Group title="Opponent">
                {opponents.map((t) => (
                  <Chip
                    key={t!.id}
                    label={t!.name}
                    on={!!filters.opponentTeamIds?.includes(t!.id)}
                    onPress={() => onChange({ ...filters, opponentTeamIds: toggle(filters.opponentTeamIds, t!.id) })}
                  />
                ))}
              </Group>
            )}
            <Group title="Count group" sub="From the hitter's side">
              {(Object.keys(COUNT_GROUP_LABELS) as CountGroup[]).map((g) => (
                <Chip
                  key={g}
                  label={COUNT_GROUP_LABELS[g]}
                  on={!!filters.countGroups?.includes(g)}
                  onPress={() => onChange({ ...filters, countGroups: toggle(filters.countGroups, g) })}
                />
              ))}
            </Group>
            <Group title="Count">
              {ALL_COUNTS.map((c: CountKey) => (
                <Chip
                  key={c}
                  label={c}
                  on={!!filters.counts?.includes(c)}
                  onPress={() => onChange({ ...filters, counts: toggle(filters.counts, c) })}
                />
              ))}
            </Group>
            <Group title="Pitch type">
              {PITCH_TYPE_CODES.map((t) => (
                <Chip
                  key={t}
                  label={t}
                  on={!!filters.pitchTypes?.includes(t)}
                  onPress={() => onChange({ ...filters, pitchTypes: toggle(filters.pitchTypes, t) })}
                />
              ))}
            </Group>
            <Group title="Runners">
              {RUNNER_OPTIONS.map((o) => (
                <Chip
                  key={o.value}
                  label={o.label}
                  on={!!filters.runners?.includes(o.value)}
                  onPress={() => onChange({ ...filters, runners: toggle(filters.runners, o.value) })}
                />
              ))}
            </Group>
            <Group title="Outs">
              {[0, 1, 2].map((o) => (
                <Chip
                  key={o}
                  label={`${o} out${o === 1 ? '' : 's'}`}
                  on={!!filters.outs?.includes(o)}
                  onPress={() => onChange({ ...filters, outs: toggle(filters.outs, o) })}
                />
              ))}
            </Group>
            <Group title="Score" sub="From the side being viewed">
              {SCORE_OPTIONS.map((o) => (
                <Chip
                  key={o.value}
                  label={o.label}
                  on={!!filters.score?.includes(o.value)}
                  onPress={() => onChange({ ...filters, score: toggle(filters.score, o.value) })}
                />
              ))}
            </Group>
            <Group title="Batter handedness">
              {(['L', 'R'] as const).map((h) => (
                <Chip
                  key={h}
                  label={`vs ${h}HB`}
                  on={!!filters.batterSides?.includes(h)}
                  onPress={() => onChange({ ...filters, batterSides: toggle(filters.batterSides, h) })}
                />
              ))}
            </Group>
            <Group title="Pitcher handedness">
              {(['L', 'R'] as const).map((h) => (
                <Chip
                  key={h}
                  label={`vs ${h}HP`}
                  on={!!filters.pitcherHands?.includes(h)}
                  onPress={() => onChange({ ...filters, pitcherHands: toggle(filters.pitcherHands, h) })}
                />
              ))}
            </Group>
            <Group title="Lineup spot">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((sp) => (
                <Chip
                  key={sp}
                  label={String(sp)}
                  on={!!filters.lineupSpots?.includes(sp)}
                  onPress={() => onChange({ ...filters, lineupSpots: toggle(filters.lineupSpots, sp) })}
                />
              ))}
            </Group>
            <Group title="Times through the order">
              {[1, 2, 3, 4].map((t) => (
                <Chip
                  key={t}
                  label={`${t}${t === 1 ? 'st' : t === 2 ? 'nd' : t === 3 ? 'rd' : 'th'}`}
                  on={!!filters.timesThrough?.includes(t)}
                  onPress={() => onChange({ ...filters, timesThrough: toggle(filters.timesThrough, t) })}
                />
              ))}
            </Group>
            <Group title="Inning">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
                <Chip
                  key={i}
                  label={String(i)}
                  on={!!filters.innings?.includes(i)}
                  onPress={() => onChange({ ...filters, innings: toggle(filters.innings, i) })}
                />
              ))}
            </Group>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function Group({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <View style={st.group}>
      <Text style={st.groupTitle}>
        {title}
        {sub ? <Text style={st.groupSub}>  {sub}</Text> : null}
      </Text>
      <View style={st.wrap}>{children}</View>
    </View>
  );
}

const st = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 8, gap: 6 },
  summary: { paddingHorizontal: 16, paddingBottom: 6, color: Colors.light.accent, fontSize: 12, fontWeight: '600' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.light.border,
  },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  headerBtn: { color: Colors.light.accent, fontSize: 16 },
  group: { paddingHorizontal: 16, paddingTop: 16 },
  groupTitle: { fontWeight: '700', fontSize: 14, marginBottom: 8 },
  groupSub: { fontWeight: '400', color: Colors.light.textSecondary, fontSize: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)', justifyContent: 'center', padding: 32 },
  menu: { backgroundColor: '#fff', borderRadius: 12, paddingVertical: 8 },
  menuTitle: { fontWeight: '700', fontSize: 15, paddingHorizontal: 16, paddingVertical: 8 },
  menuItem: { paddingHorizontal: 16, paddingVertical: 12 },
  menuText: { fontSize: 16 },
  menuTextOn: { color: Colors.light.accent, fontWeight: '700' },
});
