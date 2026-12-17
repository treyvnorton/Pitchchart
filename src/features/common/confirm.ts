import { Alert, Platform } from 'react-native';

/** Yes/no confirmation that works on iOS, Android and web. */
export function confirm(
  title: string,
  message: string,
  onYes: () => void,
  opts: { yesLabel?: string; destructive?: boolean } = {},
) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: opts.yesLabel ?? 'OK', style: opts.destructive ? 'destructive' : 'default', onPress: onYes },
  ]);
}

/** One-button notice that works on every platform. */
export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined') window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}

