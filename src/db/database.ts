import { randomUUID } from 'expo-crypto';
import { openDatabaseAsync, type SQLiteBindValue, type SQLiteDatabase } from 'expo-sqlite';

import { prepareStorage, privateData } from '@/features/files/paths';

import { migrate } from './migrations';
import { repository } from './repository';

function serializeAccess(connection: SQLiteDatabase) {
  let tail = Promise.resolve();
  function exclusive<T>(task: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
    const result = tail.then(() => task(connection));
    tail = result.then(() => undefined, () => undefined);
    return result;
  }
  return {
    exclusive,
    execAsync: (...args: Parameters<SQLiteDatabase['execAsync']>) =>
      exclusive((db) => db.execAsync(...args)),
    getFirstAsync: <T>(statement: string, ...params: SQLiteBindValue[]) =>
      exclusive((db) => db.getFirstAsync<T>(statement, params)),
    getAllAsync: <T>(statement: string, ...params: SQLiteBindValue[]) =>
      exclusive((db) => db.getAllAsync<T>(statement, params)),
    runAsync: (statement: string, ...params: SQLiteBindValue[]) =>
      exclusive((db) => db.runAsync(statement, params)),
    withExclusiveTransactionAsync: (task: (db: SQLiteDatabase) => Promise<void>) =>
      exclusive(async (db) => {
        await db.execAsync('BEGIN IMMEDIATE');
        try {
          await task(db);
          await db.execAsync('COMMIT');
        } catch (error) {
          await db.execAsync('ROLLBACK').catch(() => undefined);
          throw error;
        }
      }),
  };
}

async function initialize() {
  await prepareStorage();
  const connection = await openDatabaseAsync('casedairy.db', { useNewConnection: true }, privateData.uri);
  try {
    const database = serializeAccess(connection);
    await migrate(database);
    return { database, records: repository(database, randomUUID) };
  } catch (error) {
    await connection.closeAsync();
    throw error;
  }
}

let pending: ReturnType<typeof initialize> | undefined;
export function openStore() {
  pending ??= initialize().catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
export type Store = Awaited<ReturnType<typeof openStore>>;

