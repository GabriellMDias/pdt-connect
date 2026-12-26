import { EventEmitter } from 'node:events';
import type { PoolClient } from 'pg';
import type { PgService } from 'src/db/pg/pg.service';
import { withSankhyaImport } from './cost-center-vr-locks';

describe('Sankhya import connection ownership', () => {
  function fixture() {
    const session = Object.assign(new EventEmitter(), {
      query: jest.fn().mockResolvedValue({ rows: [{ released: true }] }),
      release: jest.fn(),
    });
    const pg = {
      pool: { connect: jest.fn().mockResolvedValue(session) },
      transaction: (run: (client: PoolClient) => Promise<void>, client: PoolClient) => run(client),
    } as unknown as PgService;
    return { pg, session };
  }

  it('returns the same connection to the pool after a confirmed unlock', async () => {
    const { pg, session } = fixture();
    await withSankhyaImport(pg, async client => {
      expect(client).toBe(session);
      expect(session.release).not.toHaveBeenCalled();
    });
    expect(session.release).toHaveBeenCalledWith(false);
    expect(session.listenerCount('error')).toBe(0);
  });

  it('discards the connection if unlocking fails without masking the import error', async () => {
    const { pg, session } = fixture();
    const failure = new Error('PDT commit rejected');
    await expect(withSankhyaImport(pg, async () => {
      session.query.mockRejectedValueOnce(new Error('unlock failed'));
      throw failure;
    })).rejects.toBe(failure);
    expect(session.release).toHaveBeenCalledWith(true);
  });

  it('discards an unconfirmed unlock without rejecting a committed import', async () => {
    const { pg, session } = fixture();
    await expect(withSankhyaImport(pg, async () => {
      session.query.mockResolvedValueOnce({ rows: [{ released: false }] });
      return [710];
    })).resolves.toEqual([710]);
    expect(session.release).toHaveBeenCalledWith(true);
  });

  it('does not issue another query on a connection lost during local work', async () => {
    const { pg, session } = fixture();
    await withSankhyaImport(pg, async () => {
      session.query.mockClear();
      session.emit('error', new Error('connection closed'));
    });
    expect(session.query).not.toHaveBeenCalled();
    expect(session.release).toHaveBeenCalledWith(true);
    expect(session.listenerCount('error')).toBe(0);
  });
});
