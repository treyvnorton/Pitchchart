/**
 * First-run setup: our team's name and its first season, including innings
 * per game (7 for high school, 9 for college, 6 for many youth leagues).
 */
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { notify } from '@/features/common/confirm';
import { isISODate } from '@/features/common/format';
import { Button, ButtonRow, Card, Field, Screen, SectionHeader, Title, palette } from '@/features/common/ui';
import { DEFAULT_INNINGS, completeSetup, defaultShortName, skipSetup, suggestSeasonName } from './actions';
import { InningsInput } from './components';
import { useOurTeam } from './hooks';

export function SetupScreen() {
  const us = useOurTeam();
  const [teamName, setTeamName] = useState(us && us.name !== 'Our Team' ? us.name : '');
  const [shortName, setShortName] = useState(us && us.shortName !== 'US' ? us.shortName : '');
  const [seasonName, setSeasonName] = useState(suggestSeasonName());
  const [startDate, setStart] = useState('');
  const [endDate, setEnd] = useState('');
  const [innings, setInnings] = useState(DEFAULT_INNINGS);

  const save = () => {
    if (!teamName.trim()) return notify('Team name needed', 'Enter your team’s name.');
    if (!seasonName.trim()) return notify('Season name needed', 'For example "Spring 2027".');
    if (startDate && !isISODate(startDate)) return notify('Check the start date', 'Use YYYY-MM-DD.');
    if (endDate && !isISODate(endDate)) return notify('Check the end date', 'Use YYYY-MM-DD.');
    completeSetup({
      teamName,
      shortName,
      season: { name: seasonName, startDate, endDate, inningsPerGame: innings },
    });
    router.replace('/');
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Set up your team', headerBackVisible: false, gestureEnabled: false }} />
      <Title sub="Name your team and its first season. You can change these later in Settings.">Welcome</Title>

      <SectionHeader title="Team" />
      <Card style={{ paddingVertical: 12 }}>
        <Field label="Team name" value={teamName} onChangeText={setTeamName} autoCapitalize="words" testID="setup-team" placeholder="e.g. Lincoln High Varsity" />
        <Field
          label="Short name"
          value={shortName}
          onChangeText={setShortName}
          maxLength={6}
          autoCapitalize="characters"
          placeholder={teamName ? defaultShortName(teamName) : 'e.g. LHS'}
          hint="Shown on the chart and scoreboard."
        />
      </Card>

      <SectionHeader title="Season" />
      <Card style={{ paddingVertical: 12 }}>
        <Field label="Season name" value={seasonName} onChangeText={setSeasonName} testID="setup-season" />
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
          hint="Every new game this season starts with this many innings. A game that ends early (mercy rule, rain, darkness) is ended from the chart’s menu."
        />
      </Card>

      <ButtonRow>
        <Button label="Get started" onPress={save} testID="setup-save" />
        <Button
          label="Skip for now"
          kind="ghost"
          onPress={() => {
            skipSetup();
            router.replace('/');
          }}
        />
      </ButtonRow>
      <Text style={{ color: palette.inkSoft, fontSize: 12, marginTop: 8 }}>
        Next, add your players in Roster and your opponents in Opponents.
      </Text>
    </Screen>
  );
}
