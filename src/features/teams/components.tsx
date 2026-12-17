/** Building blocks shared by the schedule, roster, opponent and season screens. */
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { playerName } from '@/data/repo';
import type { Game, Id, Season, Team } from '@/data/types';
import { batsThrows, formatDay, formatTime } from '@/features/common/format';
import { Badge, Jersey, ListRow, palette } from '@/features/common/ui';
import type { RosterRow } from '@/features/roster/logic';
import { matchupTitle, outcome, type Score } from '@/features/schedule/logic';

/** Horizontal chip row: "All seasons" plus each season. */
export function SeasonPicker({
  seasons,
  value,
  onChange,
  allowAll = true,
}: {
  seasons: Season[];
  value: Id | null;
  onChange: (id: Id | null) => void;
  allowAll?: boolean;
}) {
  const items: { id: Id | null; label: string }[] = [
    ...(allowAll ? [{ id: null, label: 'All seasons' }] : []),
    ...seasons.map((s) => ({ id: s.id as Id | null, label: s.name })),
  ];
  if (items.length <= 1 && allowAll && seasons.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {items.map((i) => {
          const on = i.id === value;
          return (
            <Pressable
              key={i.id ?? 'all'}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(i.id)}
              style={[s.pill, on && s.pillOn]}>
              <Text style={[s.pillText, on && { color: '#fff' }]}>{i.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

/** Game status / result badge: "W 7-3", "L 2-4", "LIVE", "Scheduled". */
export function GameBadge({ game, score }: { game: Game; score?: Score }) {
  if (game.status === 'in_progress') return <Badge label="LIVE" tone="live" />;
  if (game.status === 'final') {
    const o = outcome(score);
    if (!o || !score) return <Badge label="Final" />;
    // Scrimmages have no winner on the record: just the score.
    if (game.gameType === 'scrimmage') return <Badge label={`Final ${score.us}-${score.them}`} />;
    return (
      <Badge label={`${o} ${score.us}-${score.them}`} tone={o === 'W' ? 'win' : o === 'L' ? 'loss' : 'neutral'} />
    );
  }
  return null;
}

/** One game in a schedule list. */
export function GameRow({
  game,
  opponent,
  score,
  last,
  showSeason,
  seasonName,
}: {
  game: Game;
  opponent?: Team;
  score?: Score;
  last?: boolean;
  showSeason?: boolean;
  seasonName?: string;
}) {
  const time = game.time ? formatTime(`${game.date}T${game.time}`) : '';
  const bits = [formatDay(game.date), time, game.location, showSeason ? seasonName : undefined].filter(Boolean);
  return (
    <ListRow
      testID={`game-row-${game.id}`}
      last={last}
      onPress={() => router.push(`/schedule/${game.id}`)}
      left={<DateBlock date={game.date} />}
      title={matchupTitle(game, opponent?.name)}
      subtitle={bits.join(' · ')}
      right={<GameBadge game={game} score={score} />}
    />
  );
}

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function DateBlock({ date }: { date: string }) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return (
    <View style={s.dateBlock}>
      <Text style={s.dateMon}>{m ? MON[+m[2] - 1] : ''}</Text>
      <Text style={s.dateDay}>{m ? +m[3] : '?'}</Text>
    </View>
  );
}

/** One player in a roster list. */
export function PlayerRow({
  row,
  last,
  onPress,
  right,
}: {
  row: RosterRow;
  last?: boolean;
  onPress?: () => void;
  right?: React.ReactNode;
}) {
  const p = row.player;
  const pos = p.positions.length ? p.positions.join(', ') : '';
  const bits = [pos, p.bats || p.throws ? `B/T ${batsThrows(p)}` : '', p.active ? '' : 'Inactive'].filter(Boolean);
  return (
    <ListRow
      testID={`player-row-${p.id}`}
      last={last}
      onPress={onPress ?? (() => router.push(`/player/${p.id}`))}
      left={<Jersey number={row.number} muted={!p.active} />}
      title={playerName(p) || 'Unnamed player'}
      subtitle={bits.join(' · ') || undefined}
      right={right}
    />
  );
}

export function Muted({ children }: { children: React.ReactNode }) {
  return <Text style={{ color: palette.inkSoft, fontSize: 14 }}>{children}</Text>;
}

const s = StyleSheet.create({
  pill: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.card,
  },
  pillOn: { backgroundColor: palette.ink, borderColor: palette.ink },
  pillText: { fontSize: 14, fontWeight: '600', color: palette.ink },
  dateBlock: {
    width: 44,
    alignItems: 'center',
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#F2F1EC',
  },
  dateMon: { fontSize: 11, fontWeight: '700', color: palette.loss, letterSpacing: 0.5 },
  dateDay: { fontSize: 18, fontWeight: '700', color: palette.ink },
  label: { fontSize: 13, fontWeight: '600', color: palette.inkSoft, marginBottom: 6 },
  hint: { fontSize: 12, color: palette.inkSoft, marginTop: 6 },
  inn: {
    minWidth: 44,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.card,
    alignItems: 'center',
  },
  innOn: { backgroundColor: palette.accent, borderColor: palette.accent },
  innText: { fontSize: 16, fontWeight: '700', color: palette.ink },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.card,
    marginLeft: 6,
  },
  stepBtn: { paddingHorizontal: 14, paddingVertical: 8 },
  stepText: { fontSize: 18, fontWeight: '700', color: palette.accent },
  stepVal: { minWidth: 28, textAlign: 'center', fontSize: 16, fontWeight: '700', color: palette.ink },
});

const COMMON_INNINGS = [5, 6, 7, 9];

/**
 * Innings per game: quick picks for the common lengths, and − / + for
 * anything else (1 to 15).
 */
export function InningsInput({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  hint?: string;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {COMMON_INNINGS.map((n) => {
          const on = n === value;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(n)}
              style={[s.inn, on && s.innOn]}
              testID={`innings-${n}`}>
              <Text style={[s.innText, on && { color: '#fff' }]}>{n}</Text>
            </Pressable>
          );
        })}
        <View style={s.stepper}>
          <Pressable accessibilityLabel="Fewer innings" onPress={() => onChange(Math.max(1, value - 1))} style={s.stepBtn}>
            <Text style={s.stepText}>−</Text>
          </Pressable>
          <Text style={s.stepVal} testID="innings-value">
            {value}
          </Text>
          <Pressable accessibilityLabel="More innings" onPress={() => onChange(Math.min(15, value + 1))} style={s.stepBtn}>
            <Text style={s.stepText}>+</Text>
          </Pressable>
        </View>
      </View>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}
