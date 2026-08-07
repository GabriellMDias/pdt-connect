import type { LocalCatalogProduct } from '@/src/features/shared/products/types';
import type { StockMovementType } from '@/src/features/shared/stock-movement/types';

export type LocalNotaFiscalEntradaConference = {
  id: string;
  userId: number;
  storeId: number;
  invoicePassword: string;
  palletQuantity: number | null;
  localStatus: 'draft';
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

export type LocalNotaFiscalEntradaItem = {
  localId: number;
  id: string;
  conferenceId: string;
  userId: number;
  storeId: number;
  productId: number;
  barcode: string | null;
  productDescription: string;
  packagingDescription: string | null;
  movementType: StockMovementType;
  quantityInput: number;
  packageCount: number;
  totalQuantity: number;
  boxQuantity: number;
  boxWeight: number;
  stockQuantity: number | null;
  salePrice: number | null;
  averageCostWithTax: number | null;
  temperature: number | null;
  transmissionEventId: string | null;
  validities: LocalNotaFiscalEntradaItemValidity[];
  createdAt: string;
  updatedAt: string;
};

export type LocalNotaFiscalEntradaItemValidity = {
  id: string;
  conferenceId: string;
  itemId: string;
  userId: number;
  storeId: number;
  expirationDate: string;
  quantity: number;
  createdAt: string;
  updatedAt: string;
};

export type NotaFiscalEntradaItemValidityInput = {
  expirationDate: string;
  quantity: number;
};

export type CreateNotaFiscalEntradaItemInput = {
  conferenceId: string;
  userId: number;
  storeId: number;
  product: LocalCatalogProduct;
  movementType: StockMovementType;
  quantityInput: number;
  packageCount: number;
  totalQuantity: number;
  boxQuantity: number;
  boxWeight: number;
  temperature: number | null;
  validities: NotaFiscalEntradaItemValidityInput[];
};

export type UpdateNotaFiscalEntradaItemInput = CreateNotaFiscalEntradaItemInput & {
  id: string;
};
