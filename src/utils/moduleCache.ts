import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

function cacheName(module: string, accountKey: string): string {
  let hash = 2166136261;
  for (const char of accountKey) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `edusync_${module}_${(hash >>> 0).toString(16)}`;
}

export async function readModuleCache<T>(module: string, accountKey: string): Promise<{ items: T[]; fetchedAt: number } | null> {
  const name = cacheName(module, accountKey);
  try {
    const raw = Platform.OS === 'web'
      ? window.localStorage.getItem(name)
      : await FileSystem.readAsStringAsync(`${FileSystem.documentDirectory}${name}.json`);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return Array.isArray(value?.items) && typeof value?.fetchedAt === 'number' ? value : null;
  } catch {
    return null;
  }
}

export async function writeModuleCache<T>(module: string, accountKey: string, items: T[]): Promise<void> {
  const name = cacheName(module, accountKey);
  const raw = JSON.stringify({ items, fetchedAt: Date.now() });
  try {
    if (Platform.OS === 'web') window.localStorage.setItem(name, raw);
    else await FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}${name}.json`, raw);
  } catch {
    // Local display cache is optional; a storage error must not affect portal data.
  }
}
