import type { SQLiteDatabase } from 'expo-sqlite';

export type SQLiteDb = SQLiteDatabase;

export async function openTasksDatabase(_dbName: string): Promise<SQLiteDb | null> {
  return null;
}
