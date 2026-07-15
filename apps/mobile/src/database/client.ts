import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import { sqliteWriteCoordinator } from '@/src/database/database-write-coordinator';
import type { DatabaseExecutor } from '@/src/database/types';

const DATABASE_NAME = 'pdt-connect.db';
const DB_LOG_PREFIX = '[mobile-db]';

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function configureDatabase(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      try {
        const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
        await configureDatabase(db);
        return db;
      } catch (error) {
        console.error(`${DB_LOG_PREFIX} failed to open database`, error);
        databasePromise = null;
        throw error;
      }
    })();
  }

  return databasePromise;
}

const transactionExecutors = new WeakSet<object>();

function isTransactionExecutor(db: DatabaseExecutor): boolean {
  return transactionExecutors.has(db as object);
}

function createTaggedTransactionExecutor(
  db: DatabaseExecutor,
): DatabaseExecutor {
  const executor = new Proxy(db as object, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as DatabaseExecutor;
  transactionExecutors.add(executor as object);
  return executor;
}

export async function runSerializedDatabaseWrite<T>(
  db: DatabaseExecutor,
  operation: (executor: DatabaseExecutor) => Promise<T>,
): Promise<T> {
  if (isTransactionExecutor(db)) {
    return operation(db);
  }

  return sqliteWriteCoordinator.runExclusive(() => operation(db));
}

export async function runInTransaction<T>(
  db: DatabaseExecutor,
  scope: (transaction: DatabaseExecutor) => Promise<T>,
): Promise<T> {
  if (isTransactionExecutor(db)) {
    return scope(db);
  }

  return sqliteWriteCoordinator.runExclusive(async () => {
    const connection = db as SQLite.SQLiteDatabase;

    if (Platform.OS === 'web') {
      let result!: T;
      await connection.withTransactionAsync(async () => {
        const transaction = createTaggedTransactionExecutor(db);
        try {
          result = await scope(transaction);
        } finally {
          transactionExecutors.delete(transaction as object);
        }
      });
      return result;
    }

    let result!: T;
    await connection.withExclusiveTransactionAsync(async (transaction) => {
      transactionExecutors.add(transaction as object);
      try {
        result = await scope(transaction);
      } finally {
        transactionExecutors.delete(transaction as object);
      }
    });
    return result;
  });
}

export async function closeDatabase(): Promise<void> {
  if (!databasePromise) return;

  try {
    const db = await databasePromise;
    await db.closeAsync();
  } catch (error) {
    console.error(`${DB_LOG_PREFIX} failed to close database`, error);
  } finally {
    databasePromise = null;
  }
}
