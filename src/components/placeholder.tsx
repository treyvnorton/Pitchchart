import { StyleSheet, Text, View } from 'react-native';

/** Temporary screen body for areas another work stream is building. */
export function Placeholder({ title }: { title: string }) {
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.sub}>Coming soon</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  title: { fontSize: 20, fontWeight: '700' },
  sub: { color: '#666' },
});
