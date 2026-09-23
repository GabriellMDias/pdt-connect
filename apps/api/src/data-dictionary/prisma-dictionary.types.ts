export type DictionaryAnnotations = {
  label?: string;
  description?: string;
  sensitive?: boolean;
};

export type PrismaDictionaryModel = {
  name: string;
  objectName: string;
  schemaName: string | null;
  metadata: DictionaryAnnotations;
  fields: Array<{
    name: string;
    columnName: string;
    type: string;
    isList: boolean;
    metadata: DictionaryAnnotations;
  }>;
  relations: Array<{
    name: string;
    targetModel: string;
    from: string[];
    to: string[];
    oneToOne: boolean;
  }>;
};

export type PrismaDictionaryManifest = {
  version: number;
  hash: string;
  models: PrismaDictionaryModel[];
};

export type DictionaryCatalogColumn = {
  schemaName: string;
  objectName: string;
  objectType: 'TABLE' | 'VIEW';
  columnName: string;
  databaseType: string;
  nullable: boolean;
  primaryKey: boolean;
  displayOrder: number;
};
