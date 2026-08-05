import type { LocalCatalogProduct } from '@/src/features/shared/products/types';
import type { StockMovementType } from '@/src/features/shared/stock-movement/types';

export type LocalNotaFiscalSaidaConference = {
  id: string;
  userId: number;
  storeId: number;
  invoicePassword: string;
  currentEventId: string;
  transmissionStatus: 'pending' | 'sending' | 'sent' | 'failed';
  syncStatus: 'pending' | 'sending' | 'sent' | 'error_temporary' | 'error_permanent';
  serverAckStatus: string | null;
  lastErrorMessage: string | null;
  itemCount: number;
  pendingItemCount: number;
  createdAt: string;
  updatedAt: string;
};

export type CreateNotaFiscalSaidaConferenceInput = {
  userId: number;
  storeId: number;
  invoicePassword: string;
};

export type NotaFiscalSaidaMovementType = StockMovementType;

export type LocalNotaFiscalSaidaItem = {
  localId: number;
  id: string;
  conferenceId: string;
  userId: number;
  storeId: number;
  productId: number;
  barcode: string | null;
  productDescription: string;
  packagingDescription: string | null;
  movementType: NotaFiscalSaidaMovementType;
  quantityInput: number;
  packageCount: number;
  totalQuantity: number;
  boxQuantity: number;
  boxWeight: number;
  stockQuantity: number | null;
  salePrice: number | null;
  averageCostWithTax: number | null;
  transmissionEventId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateNotaFiscalSaidaItemInput = {
  conferenceId: string;
  userId: number;
  storeId: number;
  product: LocalCatalogProduct;
  movementType: NotaFiscalSaidaMovementType;
  quantityInput: number;
  packageCount: number;
  totalQuantity: number;
  boxQuantity: number;
  boxWeight: number;
};

export type UpdateNotaFiscalSaidaItemInput = CreateNotaFiscalSaidaItemInput & {
  id: string;
};
