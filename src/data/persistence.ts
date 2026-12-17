/**
 * Device storage for the store: one JSON blob per table in AsyncStorage
 * (works on iOS, Android and web). Swappable for SQLite later without
 * touching screens, since everything goes through ./store.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Persistence {
  load(key: string): Promise<unknown | undefined>;
  save(key: string, value: unknown): Promise<void>;
}

const PREFIX = 'pitchchart:v1:';

export function createPersistence(): Persistence {
  return {
    async load(key) {
      const raw = await AsyncStorage.getItem(PREFIX + key);
      return raw ? JSON.parse(raw) : undefined;
    },
    async save(key, value) {
      await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
    },
  };
}

/** In-memory persistence for tests. */
export function memoryPersistence(): Persistence & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    async load(key) {
      return data[key] ? JSON.parse(data[key]) : undefined;
    },
    async save(key, value) {
      data[key] = JSON.stringify(value);
    },
  };
}
