export type ConsumptionLookupItem = {
  id: number;
  description: string;
};

export type ConsumptionRow = {
  id: number;
  productId: number;
  productDescription: string;
  productStoreStatusId: number;
  type: string;
  date: string;
  quantity: number;
  averageCostWithTax: number;
  totalCost: number;
  storeId: number;
  observation: string;
  invoiceOutId: number | null;
};

export type PaginatedConsumptionRows = {
  items: ConsumptionRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type ReverseConsumptionSuccess = {
  consumptionId: number;
  productId: number;
  productDescription: string;
  storeId: number;
  date: string;
  quantity: number;
};

export type ReverseConsumptionError = {
  consumptionId: number;
  productId?: number;
  productDescription?: string;
  storeId?: number;
  date?: string;
  message: string;
};

export type ReverseConsumptionResponse = {
  total: number;
  successCount: number;
  errorCount: number;
  successes: ReverseConsumptionSuccess[];
  errors: ReverseConsumptionError[];
};

export type ConsumptionFilters = {
  initialDate: string;
  finalDate: string;
  storeIds: string[];
  consumptionTypeId?: number | null;
  productId?: number | null;
};
