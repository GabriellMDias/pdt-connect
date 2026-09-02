import type { Migration } from '@/src/database/types';

const INCOMING_INVOICE_EVENT_TYPE = 'incoming_invoice.conference.submitted';
const OUTGOING_INVOICE_EVENT_TYPE = 'outgoing_invoice.conference.submitted';

export const migration037RecoverTransmissionCoordination: Migration = {
  version: 37,
  name: 'recover_transmission_coordination',
  up: async (db) => {
    await db.execAsync(`
      UPDATE sync_outbox_events
      SET status = 'failed', failure_class = 'temporary',
          next_attempt_at = NULL, locked_at = NULL, locked_by = NULL,
          lease_expires_at = NULL,
          last_error_code = 'upgrade_recovered_unconfirmed_send',
          last_error_message =
            'Envio interrompido por reinicialização; será reenviado com o mesmo event_id.',
          updated_at = MAX(updated_at, STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
      WHERE status = 'sending';

      UPDATE transmission_job_items
      SET status = 'transmitted',
          transmitted_at = COALESCE(transmitted_at, (
            SELECT COALESCE(outbox.server_processed_at, outbox.updated_at)
            FROM sync_outbox_events outbox
            WHERE outbox.event_id = transmission_job_items.event_id
          )),
          remote_id = COALESCE(remote_id, (
            SELECT outbox.server_receipt_id
            FROM sync_outbox_events outbox
            WHERE outbox.event_id = transmission_job_items.event_id
          )),
          last_error = NULL, last_error_class = 'none',
          updated_at = MAX(updated_at, STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
      WHERE status <> 'transmitted'
        AND EXISTS (
          SELECT 1 FROM sync_outbox_events outbox
          WHERE outbox.event_id = transmission_job_items.event_id
            AND outbox.status = 'success'
        );

      UPDATE transmission_job_items
      SET status = 'retry', last_error_class = 'unknown',
          last_error = 'Execução interrompida; aguardando reconciliação pelo event_id.',
          updated_at = MAX(updated_at, STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
      WHERE status = 'transmitting'
        AND EXISTS (
          SELECT 1 FROM sync_outbox_events outbox
          WHERE outbox.event_id = transmission_job_items.event_id
            AND outbox.status IN ('pending', 'failed')
        );

      UPDATE transmission_jobs
      SET status = CASE WHEN status = 'cancelling' THEN 'cancelled' ELSE 'retry' END,
          next_attempt_at = NULL, execution_id = NULL, lock_owner = NULL,
          lock_expires_at = NULL,
          completed_at = CASE
            WHEN status = 'cancelling'
              THEN STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now')
            ELSE completed_at
          END,
          cancelled_at = CASE
            WHEN status = 'cancelling'
              THEN STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now')
            ELSE cancelled_at
          END,
          last_error_class = 'unknown',
          last_error = 'Estado de coordenação recuperado após reinicialização.',
          updated_at = MAX(updated_at, STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
      WHERE status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling');

      UPDATE transmission_jobs
      SET total_items = (
            SELECT COUNT(*) FROM transmission_job_items item
            WHERE item.job_id = transmission_jobs.job_id
          ),
          transmitted_items = (
            SELECT COUNT(*) FROM transmission_job_items item
            WHERE item.job_id = transmission_jobs.job_id
              AND item.status = 'transmitted'
          ),
          failed_items = (
            SELECT COUNT(*) FROM transmission_job_items item
            WHERE item.job_id = transmission_jobs.job_id
              AND item.status = 'failed'
          ),
          pending_items = (
            SELECT COUNT(*) FROM transmission_job_items item
            WHERE item.job_id = transmission_jobs.job_id
              AND item.status IN ('pending', 'transmitting', 'retry', 'cancelled')
          );

      UPDATE transmission_jobs
      SET status = CASE
            WHEN total_items > 0 AND transmitted_items = total_items THEN 'success'
            WHEN transmitted_items > 0 THEN 'partial_success'
            ELSE 'failed'
          END,
          completed_at = STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'),
          result_acknowledged_at = NULL,
          next_attempt_at = NULL, execution_id = NULL, lock_owner = NULL,
          lock_expires_at = NULL,
          last_error = CASE
            WHEN total_items = 0
              THEN 'Job órfão sem itens; lock liberado sem confirmar eventos.'
            ELSE last_error
          END,
          updated_at = MAX(updated_at, STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
      WHERE status IN ('pending', 'running', 'waiting_network', 'retry')
        AND (
          total_items = 0
          OR transmitted_items = total_items
          OR NOT EXISTS (
            SELECT 1 FROM transmission_job_items item
            WHERE item.job_id = transmission_jobs.job_id
              AND item.status IN ('pending', 'transmitting', 'retry')
          )
        );

      DROP TRIGGER IF EXISTS trg_incoming_invoice_outbox_insert;
      DROP TRIGGER IF EXISTS trg_incoming_invoice_outbox_update;

      CREATE TRIGGER trg_incoming_invoice_outbox_insert
      AFTER INSERT ON sync_outbox_events
      WHEN NEW.event_type = '${INCOMING_INVOICE_EVENT_TYPE}'
      BEGIN
        UPDATE incoming_invoice_conferences
        SET transmission_status = CASE NEW.status
              WHEN 'success' THEN 'sent'
              WHEN 'failed' THEN 'failed'
              WHEN 'sending' THEN 'sending'
              ELSE 'pending'
            END,
            updated_at = NEW.updated_at
        WHERE current_event_id = NEW.event_id;
      END;

      CREATE TRIGGER trg_incoming_invoice_outbox_update
      AFTER UPDATE OF status ON sync_outbox_events
      WHEN NEW.event_type = '${INCOMING_INVOICE_EVENT_TYPE}'
      BEGIN
        UPDATE incoming_invoice_conferences
        SET transmission_status = CASE NEW.status
              WHEN 'success' THEN 'sent'
              WHEN 'failed' THEN 'failed'
              WHEN 'sending' THEN 'sending'
              ELSE 'pending'
            END,
            updated_at = NEW.updated_at
        WHERE current_event_id = NEW.event_id;
      END;

      UPDATE incoming_invoice_conferences
      SET transmission_status = COALESCE((
        SELECT CASE outbox.status
          WHEN 'success' THEN 'sent'
          WHEN 'failed' THEN 'failed'
          WHEN 'sending' THEN 'sending'
          ELSE 'pending'
        END
        FROM sync_outbox_events outbox
        WHERE outbox.event_id = incoming_invoice_conferences.current_event_id
          AND outbox.event_type = '${INCOMING_INVOICE_EVENT_TYPE}'
      ), 'pending');

      DROP TRIGGER IF EXISTS trg_outgoing_invoice_outbox_insert;
      DROP TRIGGER IF EXISTS trg_outgoing_invoice_outbox_update;

      CREATE TRIGGER trg_outgoing_invoice_outbox_insert
      AFTER INSERT ON sync_outbox_events
      WHEN NEW.event_type = '${OUTGOING_INVOICE_EVENT_TYPE}'
      BEGIN
        UPDATE outgoing_invoice_conferences
        SET transmission_status = CASE NEW.status
              WHEN 'success' THEN 'sent'
              WHEN 'failed' THEN 'failed'
              WHEN 'sending' THEN 'sending'
              ELSE 'pending'
            END,
            updated_at = NEW.updated_at
        WHERE current_event_id = NEW.event_id;
      END;

      CREATE TRIGGER trg_outgoing_invoice_outbox_update
      AFTER UPDATE OF status ON sync_outbox_events
      WHEN NEW.event_type = '${OUTGOING_INVOICE_EVENT_TYPE}'
      BEGIN
        UPDATE outgoing_invoice_conferences
        SET transmission_status = CASE NEW.status
              WHEN 'success' THEN 'sent'
              WHEN 'failed' THEN 'failed'
              WHEN 'sending' THEN 'sending'
              ELSE 'pending'
            END,
            updated_at = NEW.updated_at
        WHERE current_event_id = NEW.event_id;
      END;

      UPDATE outgoing_invoice_conferences
      SET transmission_status = COALESCE((
        SELECT CASE outbox.status
          WHEN 'success' THEN 'sent'
          WHEN 'failed' THEN 'failed'
          WHEN 'sending' THEN 'sending'
          ELSE 'pending'
        END
        FROM sync_outbox_events outbox
        WHERE outbox.event_id = outgoing_invoice_conferences.current_event_id
          AND outbox.event_type = '${OUTGOING_INVOICE_EVENT_TYPE}'
      ), 'pending');

      CREATE INDEX IF NOT EXISTS idx_transmission_jobs_live_execution
        ON transmission_jobs (status, lock_expires_at, created_at);
    `);
  },
};
