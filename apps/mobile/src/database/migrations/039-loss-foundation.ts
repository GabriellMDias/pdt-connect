import type { Migration } from '@/src/database/types';
import { createStockWriteOffTables } from './038-breakage-foundation';

export const migration039CreateLossFoundation: Migration = {
  version: 39,
  name: 'create_loss_foundation',
  up: (db) => createStockWriteOffTables(db, 'loss'),
};
