import { requireOptionalNativeModule } from 'expo';
import type * as SQLiteType from 'expo-sqlite';
import { Platform } from 'react-native';

export type SQLiteDb = SQLiteType.SQLiteDatabase;

let dbPromise: Promise<SQLiteDb | null> | null = null;

export async function openTasksDatabase(dbName: string): Promise<SQLiteDb | null> {
  if (Platform.OS === 'web') return null;
  if (!requireOptionalNativeModule('ExpoSQLite')) return null;

  if (!dbPromise) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const SQLite = require('expo-sqlite') as typeof SQLiteType;
      dbPromise = SQLite.openDatabaseAsync(dbName);
    } catch {
      return null;
    }
  }
  return dbPromise;
}
