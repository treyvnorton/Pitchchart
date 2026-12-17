/**
 * Pre-game setup: both batting orders and both starting pitchers.
 * Our lineup comes from the season roster; theirs from the opponent's saved
 * roster, with the last game's order offered as a start. New opponent
 * players can be added on the spot and stay on their roster for next time.
 */
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { playerName } from '@/data/repo';
import { getTable, useRecord, useTable } from '@/data/store';
import type { Game, Id, Player, Position } from '@/data/types';
import { confirm, notify } from '@/features/common/confirm';
import { POSITIONS } from '@/features/common/format';
import {
  Button,
  ButtonRow,
  Card,
  EmptyState,
  Screen,
  SectionHeader,
  Segmented,
  palette,
} from '@/features/common/ui';
import { PlayerPicker, type QuickPlayer } from '@/features/roster/PlayerPicker';
import { isPlaceholder, rosterRows, type RosterRow } from '@/features/roster/logic';
import { addPlayer } from '@/features/teams/actions';
import { useOurTeam } from '@/features/teams/hooks';
import { lineupsLocked, saveStartingLineup, startGame } from './lineupActions';
import {
  duplicates,
  emptyLineup,
  filledCount,
  lastOrder,
  lineupFromGame,
  type DraftLineup,
} from './lineupLogic';

type Side = 'us' | 'them';

function initialDraft(game: Game, teamId: Id, allowed: Set<Id>): { draft: DraftLineup; source: string } {
  const slots = getTable('lineupSlots');
  const apps = getTable('pitchingAppearances');
  const own = lineupFromGame(slots, apps, game.id, teamId);
  if (own) {
    // Hide quick-start placeholders so the coach sees empty spots.
    const players = new Map(getTable('players').map((p) => [p.id, p]));
    const real = (id?: Id) => {
      const pl = id ? players.get(id) : undefined;
      return pl && !isPlaceholder(pl) ? pl.id : undefined;
    };
    return {
      draft: { spots: own.spots.map((s) => ({ ...s, playerId: real(s.playerId) })), pitcherId: real(own.pitcherId) },
      source: 'saved',
    };
  }
  const last = lastOrder(getTable('games'), slots, apps, teamId, game, allowed);
  if (last) return { draft: last, source: 'last' };
  return { draft: emptyLineup(), source: 'empty' };
}

export function LineupSetupScreen({ gameId }: { gameId: Id }) {
  const game = useRecord('games', gameId);
  const us = useOurTeam();
  const opp = useRecord('teams', game?.opponentId);
  const players = useTable('players');
  const entries = useTable('rosterEntries');

  // Our lineup draws from the game's season roster (or every active player if it is empty).
  const ourRows = useMemo<RosterRow[]>(() => {
    if (!game) return [];
    const season = rosterRows(players, entries, game.teamId, game.seasonId);
    return season.length ? season : rosterRows(players, entries, game.teamId, null);
  }, [players, entries, game]);
  // A scrimmage's second squad draws from our roster too; otherwise the opponent's saved roster.
  const scrimmage = game?.gameType === 'scrimmage';
  const theirRows = useMemo<RosterRow[]>(
    () => (game ? (scrimmage ? ourRows : rosterRows(players, entries, game.opponentId, null)) : []),
    [players, entries, game, scrimmage, ourRows],
  );

  const [side, setSide] = useState<Side>('us');
  const [init] = useState(() =>
    game
      ? {
          us: initialDraft(game, game.teamId, new Set(ourRows.map((r) => r.player.id))),
          them: initialDraft(game, game.opponentId, new Set(theirRows.map((r) => r.player.id))),
        }
      : null,
  );
  const [drafts, setDrafts] = useState<Record<Side, DraftLineup>>({
    us: init?.us.draft ?? emptyLineup(),
    them: init?.them.draft ?? emptyLineup(),
  });
  const [picking, setPicking] = useState<{ side: Side; spot: number | 'P' } | null>(null);
  const [posFor, setPosFor] = useState<{ side: Side; spot: number } | null>(null);

  if (!game) {
    return (
      <Screen>
        <EmptyState title="Game not found" />
      </Screen>
    );
  }
  const locked = lineupsLocked(game.id);
  const teamId = side === 'us' ? game.teamId : game.opponentId;
  const rows = side === 'us' ? ourRows : theirRows;
  const draft = drafts[side];
  const byId = new Map(players.map((p) => [p.id, p]));
  const dups = duplicates(draft);
  const source = init?.[side].source;

  const setDraft = (s: Side, fn: (d: DraftLineup) => DraftLineup) => setDrafts((all) => ({ ...all, [s]: fn(all[s]) }));

  const place = (p: Player) => {
    if (!picking) return;
    const { side: s, spot } = picking;
    setDraft(s, (d) =>
      spot === 'P'
        ? { ...d, pitcherId: p.id }
        : {
            ...d,
            spots: d.spots.map((x) =>
              x.spot === spot
                ? { ...x, playerId: p.id, position: x.position ?? (p.positions.find((q) => q !== 'P') ?? p.positions[0]) }
                : x,
            ),
          },
    );
    setPicking(null);
  };

  const addNew = (q: QuickPlayer) => {
    if (!picking) return;
    const ours = picking.side === 'us' || scrimmage;
    // New opponent faces join that team's saved roster; our new players join the game's season.
    const p = addPlayer(ours ? game.teamId : game.opponentId, q, ours ? (game.seasonId ?? null) : null);
    place(p);
  };

  const useLast = () => {
    const allowed = new Set(rows.map((r) => r.player.id));
    const last = lastOrder(getTable('games'), getTable('lineupSlots'), getTable('pitchingAppearances'), teamId, game, allowed);
    if (!last) return notify('No earlier lineup', 'There is no earlier game with a lineup for this team.');
    setDraft(side, () => last);
  };

  const save = (andStart: boolean) => {
    if (locked) return notify('Lineups are locked', 'At-bats have been charted. Make substitutions from the chart.');
    const go = () => {
      saveStartingLineup(game.id, game.teamId, drafts.us);
      saveStartingLineup(game.id, game.opponentId, drafts.them);
      if (andStart) {
        startGame(game.id);
        router.replace(`/game/${game.id}`);
      } else router.back();
    };
    const empty = 2 * 9 - filledCount(drafts.us) - filledCount(drafts.them);
    const anyDup = duplicates(drafts.us).size + duplicates(drafts.them).size > 0;
    if (anyDup) return notify('Same player twice', 'A player is in the batting order more than once.');
    if (scrimmage) {
      const ourHitters = new Set(drafts.us.spots.map((x) => x.playerId).filter(Boolean));
      if (drafts.them.spots.some((x) => x.playerId && ourHitters.has(x.playerId)))
        return notify('Same player on both squads', 'A hitter is in both batting orders. Pick a different player for one of them.');
    }
    if (empty > 0 || !drafts.us.pitcherId || !drafts.them.pitcherId) {
      confirm(
        'Some spots are empty',
        'Empty spots and pitchers are saved as placeholders ("Batter 3", "Pitcher"). You can fill them in later.',
        go,
        { yesLabel: 'Save anyway' },
      );
    } else go();
  };

  const pickerRows = picking?.side === 'them' ? theirRows : ourRows;
  // In a scrimmage a hitter can't bat for both squads.
  const usedSides: Side[] = scrimmage ? ['us', 'them'] : [picking?.side ?? 'us'];
  const used = new Set(usedSides.flatMap((sd) => drafts[sd].spots.map((s) => s.playerId)).filter(Boolean) as Id[]);
  const pitcher = draft.pitcherId ? byId.get(draft.pitcherId) : undefined;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Pre-game setup' }} />
      <Segmented
        value={side}
        onChange={setSide}
        options={[
          { value: 'us', label: (scrimmage ? us?.name : us?.shortName || us?.name) || 'Us' },
          { value: 'them', label: (scrimmage ? opp?.name : opp?.shortName || opp?.name) || 'Them' },
        ]}
      />
      {locked ? (
        <Text style={st.note}>At-bats have been charted, so starting lineups are locked. Use substitutions in the chart.</Text>
      ) : source === 'last' ? (
        <Text style={st.note}>
          Filled in from the last {scrimmage && side === 'them' ? 'scrimmage' : 'game'}
          {side === 'them' && !scrimmage ? ` against ${opp?.name ?? 'them'}` : ''}. Tap a spot to change it.
        </Text>
      ) : null}
      {rows.length === 0 ? (
        <Text style={st.note}>
          {side === 'us' || scrimmage
            ? 'Your roster is empty. Add players in the Roster tab, or use + New player when picking.'
            : `No saved roster for ${opp?.name ?? 'this team'} yet. Use + New player as you fill each spot; they are saved for next time.`}
        </Text>
      ) : null}

      <SectionHeader
        title="Batting order"
        right={!locked ? <Button label="Use last game's order" small kind="ghost" onPress={useLast} /> : null}
      />
      <Card>
        {draft.spots.map((s, i) => {
          const p = s.playerId ? byId.get(s.playerId) : undefined;
          return (
            <View key={s.spot} style={[st.spotRow, i < draft.spots.length - 1 && st.divider]}>
              <Text style={st.spotNum}>{s.spot}</Text>
              <Pressable
                style={{ flex: 1 }}
                disabled={locked}
                onPress={() => setPicking({ side, spot: s.spot })}
                testID={`spot-${s.spot}`}>
                <Text style={[st.name, !p && st.empty, p && dups.has(p.id) && { color: palette.loss }]}>
                  {p ? `${p.number ? `#${p.number} ` : ''}${playerName(p)}` : 'Tap to pick a player'}
                </Text>
              </Pressable>
              <Pressable disabled={locked} onPress={() => setPosFor({ side, spot: s.spot })} style={st.pos}>
                <Text style={st.posText}>{s.position ?? 'POS'}</Text>
              </Pressable>
            </View>
          );
        })}
      </Card>
      {!locked ? (
        <ButtonRow>
          <Button
            label="+ Add spot"
            small
            kind="secondary"
            disabled={draft.spots.length >= 12}
            onPress={() => setDraft(side, (d) => ({ ...d, spots: [...d.spots, { spot: d.spots.length + 1 }] }))}
          />
          <Button
            label="− Remove last spot"
            small
            kind="secondary"
            disabled={draft.spots.length <= 9}
            onPress={() => setDraft(side, (d) => ({ ...d, spots: d.spots.slice(0, -1) }))}
          />
        </ButtonRow>
      ) : null}
      <Text style={st.hint}>More than 9 spots for DH, extra hitter or continuous batting order.</Text>

      <SectionHeader title="Starting pitcher" />
      <Card>
        <Pressable disabled={locked} onPress={() => setPicking({ side, spot: 'P' })} style={st.spotRow}>
          <Text style={st.spotNum}>P</Text>
          <Text style={[st.name, !pitcher && st.empty, { flex: 1 }]}>
            {pitcher ? `${pitcher.number ? `#${pitcher.number} ` : ''}${playerName(pitcher)}` : 'Tap to pick the starter'}
          </Text>
        </Pressable>
      </Card>

      <ButtonRow>
        <Button label="Save & start charting" onPress={() => save(true)} disabled={locked} testID="save-start" />
        <Button label="Save" kind="secondary" onPress={() => save(false)} disabled={locked} />
      </ButtonRow>

      <PlayerPicker
        visible={!!picking}
        title={
          picking?.spot === 'P'
            ? 'Starting pitcher'
            : `Spot ${picking?.spot ?? ''} · ${picking?.side === 'them' ? (opp?.name ?? 'Them') : (us?.name ?? 'Us')}`
        }
        rows={
          picking?.spot === 'P'
            ? [...pickerRows].sort((a, b) => Number(b.player.positions.includes('P')) - Number(a.player.positions.includes('P')))
            : pickerRows
        }
        usedIds={picking?.spot === 'P' ? undefined : used}
        onPick={place}
        onAdd={addNew}
        onClear={() => {
          if (!picking) return;
          const { side: s, spot } = picking;
          setDraft(s, (d) =>
            spot === 'P'
              ? { ...d, pitcherId: undefined }
              : { ...d, spots: d.spots.map((x) => (x.spot === spot ? { spot: x.spot } : x)) },
          );
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
      <PositionModal
        visible={!!posFor}
        onClose={() => setPosFor(null)}
        onPick={(pos) => {
          if (!posFor) return;
          const { side: s, spot } = posFor;
          setDraft(s, (d) => ({ ...d, spots: d.spots.map((x) => (x.spot === spot ? { ...x, position: pos } : x)) }));
          setPosFor(null);
        }}
      />
    </Screen>
  );
}

function PositionModal({
  visible,
  onPick,
  onClose,
}: {
  visible: boolean;
  onPick: (p: Position | undefined) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={st.backdrop} onPress={onClose}>
        <View style={st.posSheet}>
          <Text style={[st.name, { marginBottom: 12 }]}>Position</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {POSITIONS.map((p) => (
              <Pressable key={p} style={st.posBtn} onPress={() => onPick(p)}>
                <Text style={st.posBtnText}>{p}</Text>
              </Pressable>
            ))}
            <Pressable style={st.posBtn} onPress={() => onPick(undefined)}>
              <Text style={[st.posBtnText, { color: palette.inkSoft }]}>None</Text>
            </Pressable>
          </View>
        </View>
      </Pressable>
    </Modal>
  );
}

const st = StyleSheet.create({
  note: { fontSize: 14, color: palette.inkSoft, marginBottom: 6 },
  hint: { fontSize: 12, color: palette.inkSoft, marginTop: 6 },
  spotRow: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingVertical: 8 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  spotNum: { width: 30, fontSize: 18, fontWeight: '700', color: palette.inkSoft },
  name: { fontSize: 16, fontWeight: '600', color: palette.ink },
  empty: { color: '#A3A8AF', fontWeight: '500' },
  pos: {
    minWidth: 48,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: palette.accentSoft,
    alignItems: 'center',
  },
  posText: { fontWeight: '700', color: palette.accent },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 24 },
  posSheet: { backgroundColor: palette.card, borderRadius: 14, padding: 18, maxWidth: 420, width: '100%', alignSelf: 'center' },
  posBtn: {
    minWidth: 56,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.line,
    alignItems: 'center',
  },
  posBtnText: { fontSize: 16, fontWeight: '700', color: palette.ink },
});
