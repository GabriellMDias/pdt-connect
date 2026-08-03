export type KnownSchemaRepairPlan = {
  table: string;
  migrationNames: readonly string[];
};

export const KNOWN_SCHEMA_REPAIR_PLANS: readonly KnownSchemaRepairPlan[] = [
  {
    table: 'sync_jobs',
    migrationNames: ['add_sync_operation_progress_and_manual_trigger'],
  },
  {
    table: 'transmission_jobs',
    migrationNames: [
      'create_persisted_transmission_jobs',
      'recover_unconfirmed_outbox_events',
    ],
  },
];
