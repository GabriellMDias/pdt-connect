export interface ProductFilterInput {
    storeId: number;
    productId?: number;
    productIds?: number[];
    barcode?: string;
    description?: string;
    merchandisingPaths?: string[];
}
export interface BuiltProductFilter {
    whereSql: string;
    parameters: unknown[];
}
export interface ProductSearchRow {
    idProduto: number;
    descricaoCompleta: string;
    descricaoLojaVirtual: string | null;
    codigoBarras: string;
    precoNormal: string | null;
    precoOferta: string | null;
    precoConnect: string | null;
    mercadologico1: number | null;
    descricaoMercadologico1: string | null;
    mercadologico2: number | null;
    descricaoMercadologico2: string | null;
    mercadologico3: number | null;
    descricaoMercadologico3: string | null;
    mercadologico4: number | null;
    descricaoMercadologico4: string | null;
    mercadologico5: number | null;
    descricaoMercadologico5: string | null;
}
export declare function buildBarcodeLookupCandidates(value: string): string[];
export declare function buildProductFilter(input: ProductFilterInput): BuiltProductFilter;
export declare function buildProductSearchQueries(input: ProductFilterInput, page: number, pageSize: number): {
    countSql: string;
    dataSql: string;
    filterParameters: unknown[];
    dataParameters: unknown[];
};
export declare function buildFilteredProductIdsQuery(input: ProductFilterInput): {
    sql: string;
    parameters: unknown[];
};
