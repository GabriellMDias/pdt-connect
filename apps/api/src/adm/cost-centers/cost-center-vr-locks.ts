import { ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { PgService } from 'src/db/pg/pg.service';

const IMPORT_KEY = 'pdt-connect:cost-center-types:sankhya';
const ALLOCATION_KEY = 'pdt-connect:cost-center-types:next-id';
type SessionKey = typeof IMPORT_KEY | `pdt-connect:cost-center-types:write:${number}`;

// Acquire inside a transaction so the timeout never leaks to the pool.
async function lock(client: PoolClient, key: SessionKey | typeof ALLOCATION_KEY) {
  await client.query("SET LOCAL lock_timeout = '5s'");
  try {
    await client.query(
      key === ALLOCATION_KEY
        ? 'SELECT pg_advisory_xact_lock(hashtext($1))'
        : 'SELECT pg_advisory_lock(hashtext($1))',
      [key],
    );
  } catch (error) {
    if ((error as { code?: string }).code === '55P03') {
      throw new ConflictException('Outra operação de tipos de rateio está em andamento. Tente novamente.');
    }
    throw error;
  }
  await client.query('SET LOCAL lock_timeout TO DEFAULT');
}

export function withSankhyaImport<T>(pg: PgService, run: (session: PoolClient) => Promise<T>) {
  return withSessionLock(pg, IMPORT_KEY, run);
}

export function withManualTypeWrite<T>(pg: PgService, vrId: number, run: (session: PoolClient) => Promise<T>) {
  return withSessionLock(pg, `pdt-connect:cost-center-types:write:${vrId}`, run);
}

// Only the session lock spans both commits. Never hold an ERP transaction during PDT work.
async function withSessionLock<T>(pg: PgService, key: SessionKey, run: (session: PoolClient) => Promise<T>) {
  const session = await pg.pool.connect();
  let acquired = false;
  let lost = false;
  const onError = () => { lost = true; };
  session.on('error', onError);
  try {
    await pg.transaction(client => lock(client, key), session);
    acquired = true;
    return await run(session);
  } finally {
    let released = false;
    try {
      if (acquired && !lost) {
        const { rows } = await session.query<{ released: boolean }>(
          'SELECT pg_advisory_unlock(hashtext($1)) AS released', [key],
        );
        released = rows[0]?.released;
      }
    } catch {
      // A failed unlock must not hide the original result or leave the lock pooled.
    } finally {
      session.off('error', onError);
      session.release(lost || !released);
    }
  }
}

// Must run first in the transaction. Even if the role defaults to REPEATABLE READ,
// MAX needs a new snapshot after the previous allocator commits.
export async function nextVrCostCenterTypeId(client: PoolClient) {
  await client.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
  await lock(client, ALLOCATION_KEY);
  const { rows } = await client.query<{ new_id: number | null }>(
    'SELECT max(id) + 1 AS new_id FROM tipocentrocusto',
  );
  return rows[0].new_id;
}
