import { API_BASE, api, authHeaders } from "../../../services/api";
import type {
  DataDictionaryEntityDetail,
  DataDictionaryEntitySummary,
  DataDictionaryField,
  DataDictionaryLogicalType,
  DataDictionaryRelation,
  DataDictionarySource,
  DataDictionarySyncStatus,
  FieldMetadataInput,
  IntrospectedObject,
  IntrospectionPreview,
  RelationInput,
} from "./types";

const BASE = `${API_BASE}/api/data-dictionary`;

type Token = string | null | undefined;

function queryString(values: Record<string, string | number | boolean | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return params.toString();
}

export const dataDictionaryApi = {
  syncStatus(token: Token, signal?: AbortSignal) {
    return api<DataDictionarySyncStatus>(`${BASE}/sync/status`, { headers: authHeaders(token), signal });
  },
  syncPdt(token: Token, signal?: AbortSignal) {
    return api<DataDictionarySyncStatus>(`${BASE}/sync/pdt-connect`, {
      method: "POST", headers: authHeaders(token), signal,
    });
  },
  refreshEntity(token: Token, id: number) {
    return api<DataDictionaryEntityDetail>(`${BASE}/entities/${id}/refresh`, {
      method: "POST", headers: authHeaders(token),
    });
  },
  listEntities(
    token: Token,
    filters: { source?: DataDictionarySource; search?: string; active?: boolean } = {},
    signal?: AbortSignal,
  ) {
    const query = queryString(filters);
    return api<DataDictionaryEntitySummary[]>(
      `${BASE}/entities${query ? `?${query}` : ""}`,
      { headers: authHeaders(token), signal },
    );
  },

  getEntity(token: Token, id: number, signal?: AbortSignal) {
    return api<DataDictionaryEntityDetail>(`${BASE}/entities/${id}`, {
      headers: authHeaders(token),
      signal,
    });
  },

  updateEntity(
    token: Token,
    id: number,
    input: { label?: string; description?: string | null; active?: boolean },
  ) {
    return api<DataDictionaryEntityDetail>(`${BASE}/entities/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(input),
    });
  },

  updateField(token: Token, fieldId: number, input: FieldMetadataInput) {
    return api<DataDictionaryEntityDetail>(`${BASE}/fields/${fieldId}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(input),
    });
  },

  listSchemas(token: Token, source: DataDictionarySource, signal?: AbortSignal) {
    const query = queryString({ source });
    return api<string[]>(`${BASE}/introspection/schemas?${query}`, {
      headers: authHeaders(token),
      signal,
    });
  },

  listObjects(token: Token, source: DataDictionarySource, schemaName: string, signal?: AbortSignal) {
    const query = queryString({ source, schemaName });
    return api<IntrospectedObject[]>(`${BASE}/introspection/objects?${query}`, {
      headers: authHeaders(token),
      signal,
    });
  },

  preview(
    token: Token,
    input: {
      source: DataDictionarySource;
      schemaName: string;
      objectName: string;
    },
    signal?: AbortSignal,
  ) {
    return api<IntrospectionPreview>(`${BASE}/introspection/preview`, {
      method: "POST",
      signal,
      headers: authHeaders(token),
      body: JSON.stringify(input),
    });
  },

  importEntity(
    token: Token,
    input: {
      source: DataDictionarySource;
      schemaName: string;
      objectName: string;
      label: string;
      description?: string | null;
      active?: boolean;
      fields: Array<
        FieldMetadataInput & {
          columnName: string;
          logicalType: DataDictionaryLogicalType;
        }
      >;
    },
  ) {
    return api<DataDictionaryEntityDetail>(`${BASE}/entities/import`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(input),
    });
  },

  createRelation(token: Token, input: RelationInput) {
    return api<DataDictionaryRelation>(`${BASE}/relations`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(input),
    });
  },

  updateRelation(token: Token, id: number, input: Partial<RelationInput>) {
    return api<DataDictionaryRelation>(`${BASE}/relations/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(input),
    });
  },
};

export function mergeEntityRelations(entity: DataDictionaryEntityDetail) {
  const byId = new Map<number, DataDictionaryRelation>();
  for (const relation of [...entity.sourceRelations, ...entity.targetRelations]) {
    byId.set(relation.id, relation);
  }
  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function sortFields(fields: DataDictionaryField[]) {
  return [...fields].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.id - b.id,
  );
}
