export type ProductListingStatus = "ACTIVE" | "INACTIVE";

export type ProductListingStore = {
  id: number;
  description: string | null;
  storeName: string | null;
  activeStatus: boolean | null;
};

export type ProductListingSummary = {
  id: string;
  storeId: number;
  store: ProductListingStore;
  description: string;
  status: ProductListingStatus;
  productCount: number;
  createdAt: string;
  updatedAt: string;
};

export type MerchandisingPathItem = {
  level: number;
  code: number | null;
  description: string | null;
};

export type ProductSearchItem = {
  idProduto: number;
  descricaoCompleta: string;
  descricaoLojaVirtual: string | null;
  codigoBarras: string;
  precoNormal: string | null;
  precoOferta: string | null;
  precoConnect: string | null;
  merchandising: MerchandisingPathItem[];
  merchandisingPath: string;
  selected: boolean;
  highlight: boolean;
  availableForStore: boolean;
};

export type PaginatedResponse<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type ProductFilters = {
  storeId: number;
  listingId: string;
  productId?: number;
  barcode?: string;
  description?: string;
  merchandisingPaths?: string[];
  selectedOnly?: boolean;
  page: number;
  pageSize: number;
};

export type MerchandisingOption = {
  code: number;
  description: string;
  path: string;
};

export type MerchandisingResponse = {
  level: number;
  parentPath: number[];
  items: MerchandisingOption[];
};

export type ProductListingInput = {
  storeId: number;
  description: string;
  status: ProductListingStatus;
  clearProductsOnStoreChange?: boolean;
};
