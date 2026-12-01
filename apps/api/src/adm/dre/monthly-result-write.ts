import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';

export function withMonthlyResultWrite<T>(
  prisma: PrismaService,
  storeId: number,
  month: Date,
  write: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const monthNumber = String(month.getUTCMonth() + 1).padStart(2, '0');
  // Keep the key used by existing manual-edit workers during a rolling update.
  const lockKey = `daily-result-edit-values:${storeId}:${month.getUTCFullYear()}-${monthNumber}-01`;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text`;
    // Read the committed state after acquiring the lock.
    return write(tx);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}
