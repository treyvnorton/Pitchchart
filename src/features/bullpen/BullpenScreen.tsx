/**
 * Bullpen chart. One row per active pitch type with a Ball and a Strike
 * button, so each pitch is one tap. Live totals and strike % by type above.
 */
import { router, Stack } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PITCH_TYPE_CODES } from '@/data/pitchTypes';
import { playerName } from '@/data/repo';
import { useRecord, useSettings, useTable } from '@/data/store';
import type { Id, PitchTypeCode } from '@/data/types';
import { confirm } from '@/features/common/confirm';
import { formatLongDate } from '@/features/common/format';
import { Badge, Button, ButtonRow, Card, EmptyState, Screen, SectionHeader, StatTiles, palette } from '@/features/common/ui';
import { bullpenSummary, fmtPct } from '@/stats/bullpen';
import { useAccess } from '@/sync/access';
import { deleteBullpen, pitchesOf, recordBullpenPitch, setBullpenStatus, undoBullpenPitch } from './actions';

export function BullpenScreen({ bullpenId }: { bullpenId: Id }) {
  const bullpen = useRecord('bullpens', bullpenId);
  const pitcher = useRecord('players', bullpen?.pitcherId);
  const all = useTable('bullpenPitches');
  const { pitchTypes } = useSettings();
  const access = useAccess();
  const pitches = useMemo(() => pitchesOf(bullpenId, all), [bullpenId, all]);
  const sum = useMemo(() => bullpenSummary(pitches), [pitches]);

  if (!bullpen) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Bullpen' }} />
        <EmptyState title="Bullpen not found" action={<Button label="Back" onPress={() => router.back()} />} />
      </Screen>
    );
  }

  const live = bullpen.status === 'in_progress';
  const canChart = access.editor && live;
  const nameOf = (code: PitchTypeCode) => pitchTypes.find((t) => t.code === code)?.name ?? code;
  // Active pitch types, plus any already thrown in this session.
  const thrown = new Set(pitches.map((p) => p.type));
  const rows = PITCH_TYPE_CODES.filter((c) => pitchTypes.find((t) => t.code === c)?.active !== false || thrown.has(c));
  const lineFor = (code: PitchTypeCode) => sum.byType.find((r) => r.type === code);
  const recent = pitches.slice(-12);

  return (
    <Screen>
      <Stack.Screen options={{ title: `Bullpen: ${playerName(pitcher) || 'Pitcher'}` }} />
      <View style={st.head}>
        <Text style={st.meta}>{formatLongDate(bullpen.date)}</Text>
        {live ? <Badge label="LIVE" tone="live" /> : <Badge label="Final" />}
      </View>
      <StatTiles
        items={[
          { label: 'Pitches', value: sum.pitches },
          { label: 'Strikes', value: sum.strikes },
          { label: 'Balls', value: sum.balls },
          { label: 'Strike %', value: fmtPct(sum.strikePct) },
        ]}
      />

      <SectionHeader title={canChart ? 'Tap ball or strike' : 'By pitch type'} />
      <Card>
        {rows.map((code, i) => {
          const line = lineFor(code);
          if (!canChart && !line) return null;
          return (
            <View key={code} style={[st.row, i < rows.length - 1 && st.divider]}>
              <View style={{ flex: 1 }}>
                <Text style={st.code}>
                  {code} <Text style={st.name}>{nameOf(code)}</Text>
                </Text>
                <Text style={st.sub}>
                  {line
                    ? `${line.pitches} thrown · ${fmtPct(line.mixPct)} of mix · ${fmtPct(line.strikePct)} strikes`
                    : 'None yet'}
                </Text>
              </View>
              {canChart ? (
                <>
                  <Pressable
                    testID={`ball-${code}`}
                    accessibilityLabel={`${nameOf(code)} ball`}
                    onPress={() => recordBullpenPitch(bullpen, code, false)}
                    style={({ pressed }) => [st.btn, st.ball, pressed && st.pressed]}>
                    <Text style={[st.btnText, { color: palette.ink }]}>Ball</Text>
                  </Pressable>
                  <Pressable
                    testID={`strike-${code}`}
                    accessibilityLabel={`${nameOf(code)} strike`}
                    onPress={() => recordBullpenPitch(bullpen, code, true)}
                    style={({ pressed }) => [st.btn, st.strike, pressed && st.pressed]}>
                    <Text style={[st.btnText, { color: '#fff' }]}>Strike</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          );
        })}
      </Card>

      {recent.length ? (
        <>
          <SectionHeader title={`Last ${recent.length} pitches`} />
          <View style={st.strip}>
            {recent.map((p) => (
              <View key={p.id} style={[st.pill, p.strike ? st.pillStrike : st.pillBall]}>
                <Text style={[st.pillText, p.strike && { color: '#fff' }]}>
                  {p.type} {p.strike ? 'S' : 'B'}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {bullpen.notes ? <Text style={[st.meta, { marginTop: 12 }]}>{bullpen.notes}</Text> : null}

      {access.editor ? (
        <ButtonRow>
          {live ? (
            <>
              <Button label="Undo last" kind="secondary" disabled={!pitches.length} onPress={() => undoBullpenPitch(bullpen.id)} />
              <Button
                label="Finish bullpen"
                onPress={() => {
                  setBullpenStatus(bullpen.id, 'final');
                  if (pitcher) router.replace(`/player/${pitcher.id}`);
                }}
              />
            </>
          ) : (
            <Button label="Reopen" kind="secondary" onPress={() => setBullpenStatus(bullpen.id, 'in_progress')} />
          )}
          {pitcher ? <Button label="Pitcher page" kind="ghost" onPress={() => router.push(`/player/${pitcher.id}`)} /> : null}
        </ButtonRow>
      ) : null}

      {access.editor ? (
        <View style={{ marginTop: 24 }}>
          <Button
            label="Delete bullpen"
            kind="danger"
            onPress={() =>
              confirm('Delete bullpen?', `This removes the session and its ${sum.pitches} pitches.`, () => {
                deleteBullpen(bullpen.id);
                router.back();
              }, { yesLabel: 'Delete', destructive: true })
            }
          />
        </View>
      ) : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  meta: { fontSize: 14, color: palette.inkSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.line },
  code: { fontSize: 18, fontWeight: '800', color: palette.ink },
  name: { fontSize: 14, fontWeight: '500', color: palette.inkSoft },
  sub: { fontSize: 12, color: palette.inkSoft, marginTop: 2 },
  btn: { minWidth: 72, paddingVertical: 14, borderRadius: 10, alignItems: 'center', borderWidth: 1 },
  ball: { backgroundColor: palette.card, borderColor: palette.line },
  strike: { backgroundColor: palette.accent, borderColor: palette.accent },
  pressed: { opacity: 0.6 },
  btnText: { fontSize: 16, fontWeight: '700' },
  strip: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, borderWidth: 1 },
  pillBall: { backgroundColor: palette.card, borderColor: palette.line },
  pillStrike: { backgroundColor: palette.accent, borderColor: palette.accent },
  pillText: { fontSize: 12, fontWeight: '700', color: palette.ink },
});
