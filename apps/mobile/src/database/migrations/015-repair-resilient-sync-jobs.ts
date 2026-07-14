import type { Migration } from '@/src/database/types';
import { migration014CreateResilientSyncJobs } from '@/src/database/migrations/014-resilient-sync-jobs';

export const migration015RepairResilientSyncJobs: Migration = {
  version: 15,
  name: 'repair_resilient_sync_jobs_schema',
  up: async (db) => {
    // A migration 014 e idempotente. Executa-la novamente repara bancos cujo
    // user_version e a estrutura real tenham ficado divergentes.
    await migration014CreateResilientSyncJobs.up(db);
  },
};
