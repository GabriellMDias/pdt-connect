import type { Migration } from '@/src/database/types';
import { migration001CreateAppMeta } from '@/src/database/migrations/001-app-meta';
import { migration002CreateAuthUsers } from '@/src/database/migrations/002-auth-users';
import { migration003CreateAuthSessions } from '@/src/database/migrations/003-auth-sessions';
import { migration004CreateSyncOutboxEvents } from '@/src/database/migrations/004-sync-outbox-events';
import { migration005CreateSyncRuns } from '@/src/database/migrations/005-sync-runs';
import { migration006CreateBootstrapMasterData } from '@/src/database/migrations/006-bootstrap-master-data';
import { migration007CreateRuptureFoundation } from '@/src/database/migrations/007-rupture-foundation';
import { migration008CreateHomeFavorites } from '@/src/database/migrations/008-home-favorites';
import { migration009CreateUserPreferences } from '@/src/database/migrations/009-user-preferences';
import { migration010CreateExchangeFoundation } from '@/src/database/migrations/010-exchange-foundation';
import { migration011CreateConsumptionFoundation } from '@/src/database/migrations/011-consumption-foundation';
import { migration012CreateProductionFoundation } from '@/src/database/migrations/012-production-foundation';
import { migration013CreateBalanceFoundation } from '@/src/database/migrations/013-balance-foundation';
import { migration014CreateResilientSyncJobs } from '@/src/database/migrations/014-resilient-sync-jobs';
import { migration015RepairResilientSyncJobs } from '@/src/database/migrations/015-repair-resilient-sync-jobs';
import { migration016AddCatalogProductQuantityScale } from '@/src/database/migrations/016-catalog-product-quantity-scale';
import { migration017CreateDeviceAuthAndOfflineUsers } from '@/src/database/migrations/017-device-auth-and-offline-users';
import { migration018AddSyncJobCancellation } from '@/src/database/migrations/018-sync-job-cancellation';
import { migration019AddSyncOperationProgress } from '@/src/database/migrations/019-sync-operation-progress';
import { migration020CreateTransmissionJobs } from '@/src/database/migrations/020-transmission-jobs';
import { migration021RecoverUnconfirmedOutbox } from '@/src/database/migrations/021-recover-unconfirmed-outbox';
import { migration022CreateOutgoingInvoiceFoundation } from '@/src/database/migrations/022-outgoing-invoice-foundation';
import { migration023CreateOutgoingInvoiceItems } from '@/src/database/migrations/023-outgoing-invoice-items';
import { migration024AddOutgoingInvoiceTransmission } from '@/src/database/migrations/024-outgoing-invoice-transmission';
import { migration025AddOutgoingInvoiceTransmissionCycles } from '@/src/database/migrations/025-outgoing-invoice-transmission-cycles';
import { migration026CreateIncomingInvoiceFoundation } from '@/src/database/migrations/026-incoming-invoice-foundation';
import { migration027CreateIncomingInvoiceItems } from '@/src/database/migrations/027-incoming-invoice-items';
import { migration028RenameIncomingInvoicePassword } from '@/src/database/migrations/028-rename-incoming-invoice-password';
import { migration029CreateIncomingInvoiceItemValidities } from '@/src/database/migrations/029-incoming-invoice-item-validities';
import { migration030AddIncomingInvoicePalletQuantity } from '@/src/database/migrations/030-incoming-invoice-pallet-quantity';
import { migration031AddIncomingInvoiceItemDetails } from '@/src/database/migrations/031-incoming-invoice-item-details';
import { migration032AddIncomingInvoiceItemTemperature } from '@/src/database/migrations/032-incoming-invoice-item-temperature';
import { migration033EnforceIncomingInvoiceIntegrity } from '@/src/database/migrations/033-incoming-invoice-integrity';
import { migration034AddCatalogProductTemperature } from '@/src/database/migrations/034-catalog-product-temperature';
import { migration035AddIncomingInvoiceTransmission } from '@/src/database/migrations/035-incoming-invoice-transmission';
import { migration036CreateCatalogProductBarcodes } from '@/src/database/migrations/036-catalog-product-barcodes';
import { migration037RecoverTransmissionCoordination } from '@/src/database/migrations/037-recover-transmission-coordination';
import { migration038CreateBreakageFoundation } from '@/src/database/migrations/038-breakage-foundation';
import { migration039CreateLossFoundation } from '@/src/database/migrations/039-loss-foundation';

export const migrations: readonly Migration[] = [
  migration001CreateAppMeta,
  migration002CreateAuthUsers,
  migration003CreateAuthSessions,
  migration004CreateSyncOutboxEvents,
  migration005CreateSyncRuns,
  migration006CreateBootstrapMasterData,
  migration007CreateRuptureFoundation,
  migration008CreateHomeFavorites,
  migration009CreateUserPreferences,
  migration010CreateExchangeFoundation,
  migration011CreateConsumptionFoundation,
  migration012CreateProductionFoundation,
  migration013CreateBalanceFoundation,
  migration014CreateResilientSyncJobs,
  migration015RepairResilientSyncJobs,
  migration016AddCatalogProductQuantityScale,
  migration017CreateDeviceAuthAndOfflineUsers,
  migration018AddSyncJobCancellation,
  migration019AddSyncOperationProgress,
  migration020CreateTransmissionJobs,
  migration021RecoverUnconfirmedOutbox,
  migration022CreateOutgoingInvoiceFoundation,
  migration023CreateOutgoingInvoiceItems,
  migration024AddOutgoingInvoiceTransmission,
  migration025AddOutgoingInvoiceTransmissionCycles,
  migration026CreateIncomingInvoiceFoundation,
  migration027CreateIncomingInvoiceItems,
  migration028RenameIncomingInvoicePassword,
  migration029CreateIncomingInvoiceItemValidities,
  migration030AddIncomingInvoicePalletQuantity,
  migration031AddIncomingInvoiceItemDetails,
  migration032AddIncomingInvoiceItemTemperature,
  migration033EnforceIncomingInvoiceIntegrity,
  migration034AddCatalogProductTemperature,
  migration035AddIncomingInvoiceTransmission,
  migration036CreateCatalogProductBarcodes,
  migration037RecoverTransmissionCoordination,
  migration038CreateBreakageFoundation,
  migration039CreateLossFoundation,
];

export const LATEST_MIGRATION_VERSION = migrations[migrations.length - 1]?.version ?? 0;
