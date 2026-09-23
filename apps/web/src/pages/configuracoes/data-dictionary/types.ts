export type DataDictionarySource = "VRMASTER" | "PDT_CONNECT";
export type DataDictionarySyncStatus = {
  state: "idle" | "running" | "success" | "error";
  lastStartedAt: string | null;
  lastFinishedAt: string | null;
  result?: { entities: number; fields: number; relations: number; unavailableModels: number };
  error?: string;
};
export type DataDictionaryObjectType = "TABLE" | "VIEW";
export type DataDictionaryLogicalType =
  | "TEXT"
  | "INTEGER"
  | "DECIMAL"
  | "BOOLEAN"
  | "DATE"
  | "DATETIME"
  | "TIME"
  | "UUID"
  | "MONEY"
  | "PERCENT"
  | "JSON";
export type DataDictionaryRelationType =
  | "ONE_TO_ONE"
  | "ONE_TO_MANY"
  | "MANY_TO_ONE"
  | "MANY_TO_MANY";

export const LOGICAL_TYPES: DataDictionaryLogicalType[] = [
  "TEXT",
  "INTEGER",
  "DECIMAL",
  "BOOLEAN",
  "DATE",
  "DATETIME",
  "TIME",
  "UUID",
  "MONEY",
  "PERCENT",
  "JSON",
];

export const RELATION_TYPES: DataDictionaryRelationType[] = [
  "ONE_TO_ONE",
  "ONE_TO_MANY",
  "MANY_TO_ONE",
  "MANY_TO_MANY",
];

export type DataDictionaryEntitySummary = {
  id: number;
  source: DataDictionarySource;
  schemaName: string;
  objectName: string;
  objectType: DataDictionaryObjectType;
  label: string;
  description: string | null;
  active: boolean;
  prismaModel?: string | null;
  schemaMetadata?: { label?: string; description?: string } | null;
  isPresent?: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { fields: number };
};

export type DataDictionaryField = {
  id: number;
  entityId: number;
  columnName: string;
  label: string;
  description: string | null;
  databaseType: string;
  logicalType: DataDictionaryLogicalType;
  nullable: boolean;
  primaryKey: boolean;
  prismaField?: string | null;
  schemaMetadata?: { label?: string; description?: string } | null;
  isPresent?: boolean;
  sensitive?: boolean;
  visible: boolean;
  searchable: boolean;
  filterable: boolean;
  sortable: boolean;
  defaultFormat: string | null;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
};

type RelationEntityRef = {
  id: number;
  label: string;
  source: DataDictionarySource;
};

type RelationFieldRef = {
  id: number;
  columnName: string;
  label: string;
};

export type DataDictionaryRelation = {
  origin?: "MANUAL" | "POSTGRES" | "PRISMA";
  isPresent?: boolean;
  fieldPairs?: Array<{ sourceColumnName: string; targetColumnName: string }> | null;
  id: number;
  name: string;
  sourceEntityId: number;
  sourceFieldId: number;
  targetEntityId: number;
  targetFieldId: number;
  relationType: DataDictionaryRelationType;
  active: boolean;
  sourceEntity: RelationEntityRef;
  sourceField: RelationFieldRef;
  targetEntity: RelationEntityRef;
  targetField: RelationFieldRef;
};

export type DataDictionaryEntityDetail = DataDictionaryEntitySummary & {
  fields: DataDictionaryField[];
  sourceRelations: DataDictionaryRelation[];
  targetRelations: DataDictionaryRelation[];
};

export type IntrospectedObject = {
  schemaName: string;
  objectName: string;
  objectType: DataDictionaryObjectType;
};

export type IntrospectedField = {
  columnName: string;
  databaseType: string;
  logicalType: DataDictionaryLogicalType;
  nullable: boolean;
  primaryKey: boolean;
  displayOrder: number;
  suggestedLabel: string;
};

export type IntrospectionPreview = IntrospectedObject & {
  relations?: Array<{
    name: string;
    sourceSchemaName: string;
    sourceObjectName: string;
    targetSchemaName: string;
    targetObjectName: string;
    fieldPairs: Array<{ sourceColumnName: string; targetColumnName: string }>;
    relationType: DataDictionaryRelationType;
  }>;
  source: DataDictionarySource;
  suggestedLabel: string;
  fields: IntrospectedField[];
};

export type FieldMetadataInput = {
  label?: string;
  description?: string | null;
  logicalType?: DataDictionaryLogicalType;
  visible?: boolean;
  searchable?: boolean;
  filterable?: boolean;
  sortable?: boolean;
  defaultFormat?: string | null;
  displayOrder?: number;
};

export type RelationInput = {
  name: string;
  sourceEntityId: number;
  sourceFieldId: number;
  targetEntityId: number;
  targetFieldId: number;
  relationType: DataDictionaryRelationType;
  active: boolean;
};
