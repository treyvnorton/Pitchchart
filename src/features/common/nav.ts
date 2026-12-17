import { router } from 'expo-router';

/**
 * Navigate to a route owned by another work stream that may not exist yet
 * (e.g. stats pages), without failing typed-route checks.
 */
export function pushLoose(path: string) {
  router.push(path as never);
}
