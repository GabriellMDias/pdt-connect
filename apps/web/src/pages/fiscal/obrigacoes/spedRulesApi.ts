import { api, authHeaders } from "../../../services/api";

export type SpedRuleKind =
  | "ITEM_PREDICATE"
  | "LOOKUP_PREDICATE"
  | "AGGREGATE_RECONCILIATION"
  | "REPORT_PROJECTION"
  | "FIXED_CODE";

export type SpedRuleSource = "FIXED_CODE" | "CONFIGURABLE";
export type SpedRuleSeverity = "ERROR" | "WARNING" | "INFO";
export type SpedRuleVersionStatus = "DRAFT" | "PUBLISHED" | "RETIRED";
export type SpedRuleOperationalMode =
  | "FIXED_ONLY"
  | "SHADOW"
  | "CONFIGURABLE_OFFICIAL"
  | "DISABLED";

export type ItemPredicateFieldPath =
  | "C170.COD_ITEM"
  | "C170.COD_NAT"
  | "C170.CFOP"
  | "C170.CST_ICMS"
  | "C170.VL_ICMS";

export type LookupPredicateFieldPath =
  | ItemPredicateFieldPath
  | "0200.COD_ITEM"
  | "0200.TIPO_ITEM"
  | "0200.DESCR_ITEM"
  | "0400.DESCR_NAT";

export type EditablePredicateFieldPath =
  | ItemPredicateFieldPath
  | LookupPredicateFieldPath;

export type ItemPredicateOperator =
  | "EQ"
  | "NEQ"
  | "IN"
  | "NOT_IN"
  | "GT"
  | "GTE"
  | "LT"
  | "LTE"
  | "IS_EMPTY"
  | "IS_NOT_EMPTY"
  | "IS_ZERO"
  | "IS_NOT_ZERO";

export type SpedRuleExceptionOperator =
  | "EQ"
  | "NEQ"
  | "IN"
  | "NOT_IN"
  | "IS_EMPTY"
  | "IS_NOT_EMPTY"
  | "STARTS_WITH"
  | "CONTAINS";

export type ItemPredicateCondition = {
  field: EditablePredicateFieldPath;
  operator: ItemPredicateOperator;
  value?: string | number;
  values?: Array<string | number>;
};

export type ItemPredicateConditionNode =
  | ItemPredicateCondition
  | { all?: ItemPredicateConditionNode[]; any?: ItemPredicateConditionNode[] };

export type ItemPredicateConditionGroup = {
  all?: ItemPredicateConditionNode[];
  any?: ItemPredicateConditionNode[];
};

export type ItemPredicateDefinition = {
  dslVersion: 1;
  kind: "ITEM_PREDICATE";
  root: "C170";
  fixedAnalysisCode: string;
  severity: "ERROR";
  when: ItemPredicateConditionGroup;
  message: string;
};

export type LookupPredicateDefinition = {
  dslVersion: 1;
  kind: "LOOKUP_PREDICATE";
  root: "C170";
  fixedAnalysisCode: string;
  severity: "ERROR";
  missingLookupBehavior?: "FAIL" | "USE_NULL";
  when: ItemPredicateConditionGroup;
  message: string;
};

export type SpedRuleVersion = {
  id: number;
  ruleId: number;
  version: number;
  status: SpedRuleVersionStatus;
  definition:
    | ItemPredicateDefinition
    | LookupPredicateDefinition
    | Record<string, unknown>;
  resultDefinition: Record<string, unknown>;
  checksum: string;
  createdByUserId: number | null;
  approvedByUserId: number | null;
  createdAt: string;
  publishedAt: string | null;
  exceptions?: SpedRuleException[];
};

export type SpedRuleException = {
  id: number;
  ruleVersionId: number;
  name: string;
  description: string | null;
  condition: Record<string, unknown>;
  field: EditablePredicateFieldPath | null;
  operator: SpedRuleExceptionOperator | null;
  value: string | number | null;
  values: Array<string | number> | null;
  active: boolean;
  order: number;
  validFrom: string | null;
  validUntil: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SpedRuleListItem = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  groupId: number | null;
  groupCode: string | null;
  group: string;
  legacyGroupName: string | null;
  kind: SpedRuleKind;
  source: SpedRuleSource;
  severity: SpedRuleSeverity;
  active: boolean;
  operationalMode: SpedRuleOperationalMode;
  executionOrder: number;
  updatedAt: string;
  currentVersionId: number | null;
  currentVersion: number | null;
  currentVersionStatus: SpedRuleVersionStatus | null;
  publishedAt: string | null;
  shadowMode: boolean;
  shadowModeActive: boolean;
  officialModeActive: boolean;
  hasRecentDivergence: boolean;
  hasRecentShadowFailure: boolean;
};

export type SpedRuleDetail = SpedRuleListItem & {
  createdByUserId: number | null;
  createdAt: string;
  updatedAt: string;
  currentVersionDetail: SpedRuleVersion | null;
  versions: SpedRuleVersion[];
  recentShadowExecutions: SpedRuleExecution[];
};

export type SpedAnalysisGroup = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  sortOrder: number;
  rulesCount: number;
  configurableRulesCount: number;
  fixedRulesCount: number;
  supportsConfigurableRules: boolean;
  customizationSupport: "CONFIGURABLE" | "METADATA_ONLY" | "NONE";
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type SpedFieldCatalogItem = {
  key: string;
  label: string;
  origin: "NOTE" | "C100" | "C170" | "0200" | "0400";
  valueType: "string" | "number";
  dataType: "string" | "int" | "decimal" | "boolean" | "date" | "datetime";
  operators: ItemPredicateOperator[];
  canUseInItemPredicateCondition: boolean;
  canUseInLookupPredicateCondition: boolean;
  canUseInResult: boolean;
  canUseInAggregateParent?: boolean;
  canUseInAggregateChild?: boolean;
  canUseInAggregateResult?: boolean;
  canUseInReportProjectionCondition?: boolean;
  canUseInReportProjectionResult?: boolean;
  canUseInGrouping?: boolean;
  canUseInAggregation?: boolean;
};

export type CreateSpedRulePayload = {
  code: string;
  name: string;
  description?: string;
  groupId?: number | null;
  source?: SpedRuleSource;
  kind?: SpedRuleKind;
  severity?: SpedRuleSeverity;
  active?: boolean;
  operationalMode?: SpedRuleOperationalMode;
  definition?: Record<string, unknown>;
  resultDefinition?: Record<string, unknown>;
  publish?: boolean;
  executionOrder?: number;
  reason?: string;
};

export type SpedRuleExecution = {
  id: string;
  ruleVersionId: number | null;
  arquivoAnaliseId: number;
  mode: "OFFICIAL" | "SHADOW" | "DRY_RUN";
  status: "PENDING" | "RUNNING" | "SUCCESS" | "FAILED" | "SKIPPED";
  issueCount: number | null;
  durationMs: number | null;
  errorMessage: string | null;
  summary: Record<string, unknown> | null;
  sampleIssues: unknown[] | null;
  startedAt: string;
  finishedAt: string | null;
};

export type SpedRuleAuditLog = {
  id: string;
  ruleId: number;
  ruleVersionId: number | null;
  action: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  userId: number | null;
  user: { id: number; name: string; email: string } | null;
  createdAt: string;
};

export type SpedRuleAuditResponse = {
  page: number;
  pageSize: number;
  total: number;
  items: SpedRuleAuditLog[];
};

export type SpedArquivoAnalise = {
  id: number;
  dataImportacao: string;
  mesRef: string;
  arquivoNome: string;
  user?: { name: string };
  store?: { storeName: string };
  statusAnalise?: { descricao: string };
};

export type SpedArquivoAnaliseResponse = {
  items: SpedArquivoAnalise[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type SpedRuleTestRunResponse = {
  testRunId: string;
  status: "SUCCESS" | "FAILED";
  durationMs: number;
  ruleId: number;
  ruleVersionId: number;
  version: number;
  versionStatus: SpedRuleVersionStatus;
  arquivoAnaliseId: number;
  arquivoNome: string;
  fixedAnalysisCode: string;
  fixedCount: number | null;
  configurableCount: number;
  difference: number | null;
  divergenceCount: number | null;
  countMatches: boolean | null;
  contentMatches: boolean | null;
  fixedErrorMessage: string | null;
  configurableSummary?: Record<string, unknown>;
  sample: Array<Record<string, unknown>>;
  missingInConfigurableSample: Array<Record<string, unknown>>;
  extraInConfigurableSample: Array<Record<string, unknown>>;
};

const BASE = "/api/analysis/sped/rules";
const GROUPS_BASE = "/api/analysis/sped/groups";

export const spedRulesApi = {
  list(token?: string | null) {
    return api<SpedRuleListItem[]>(BASE, {
      headers: authHeaders(token),
    });
  },

  fieldCatalog(token?: string | null) {
    return api<SpedFieldCatalogItem[]>(`${BASE}/field-catalog`, {
      headers: authHeaders(token),
    });
  },

  listGroups(token?: string | null) {
    return api<SpedAnalysisGroup[]>(GROUPS_BASE, {
      headers: authHeaders(token),
    });
  },

  createGroup(
    payload: {
      code: string;
      name: string;
      description?: string;
      active?: boolean;
      sortOrder?: number;
    },
    token?: string | null,
  ) {
    return api<SpedAnalysisGroup>(GROUPS_BASE, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
  },

  updateGroup(
    id: number,
    payload: {
      name?: string;
      description?: string;
      sortOrder?: number;
      reason?: string;
    },
    token?: string | null,
  ) {
    return api<SpedAnalysisGroup>(`${GROUPS_BASE}/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
  },

  updateGroupActive(
    id: number,
    active: boolean,
    reason?: string,
    token?: string | null,
  ) {
    return api<SpedAnalysisGroup>(`${GROUPS_BASE}/${id}/active`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify({ active, reason }),
    });
  },

  deleteGroup(id: number, token?: string | null) {
    return api<{ id: number; code: string; deleted: boolean; archived: boolean }>(
      `${GROUPS_BASE}/${id}`,
      {
        method: "DELETE",
        headers: authHeaders(token),
      },
    );
  },

  create(payload: CreateSpedRulePayload, token?: string | null) {
    return api<SpedRuleDetail>(BASE, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
  },

  update(
    id: number,
    payload: {
      name?: string;
      description?: string;
      severity?: SpedRuleSeverity;
      executionOrder?: number;
      reason?: string;
    },
    token?: string | null,
  ) {
    return api<SpedRuleDetail>(`${BASE}/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
  },

  updateRuleGroup(
    id: number,
    groupId: number | null,
    reason?: string,
    token?: string | null,
  ) {
    return api<SpedRuleDetail>(`${BASE}/${id}/group`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify({ groupId, reason }),
    });
  },

  remove(id: number, reason?: string, token?: string | null) {
    return api<{ id: number; code: string; deleted: boolean; archived: boolean }>(
      `${BASE}/${id}`,
      {
        method: "DELETE",
        headers: authHeaders(token),
        body: JSON.stringify({ reason }),
      },
    );
  },

  get(id: number, token?: string | null) {
    return api<SpedRuleDetail>(`${BASE}/${id}`, {
      headers: authHeaders(token),
    });
  },

  versions(id: number, token?: string | null) {
    return api<SpedRuleVersion[]>(`${BASE}/${id}/versions`, {
      headers: authHeaders(token),
    });
  },

  audit(id: number, token?: string | null) {
    return api<SpedRuleAuditResponse>(`${BASE}/${id}/audit?page=1&pageSize=100`, {
      headers: authHeaders(token),
    });
  },

  createDraft(
    id: number,
    payload: {
      when?: ItemPredicateConditionGroup;
      message?: string;
      reason?: string;
    },
    token?: string | null,
  ) {
    return api<SpedRuleVersion>(`${BASE}/${id}/draft`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
  },

  publish(id: number, versionId?: number, reason?: string, token?: string | null) {
    return api<SpedRuleDetail>(`${BASE}/${id}/publish`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ versionId, reason }),
    });
  },

  rollback(id: number, versionId?: number, reason?: string, token?: string | null) {
    return api<SpedRuleDetail>(`${BASE}/${id}/rollback`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ versionId, reason }),
    });
  },

  updateActive(id: number, active: boolean, reason?: string, token?: string | null) {
    return api<SpedRuleDetail>(`${BASE}/${id}/active`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify({ active, reason }),
    });
  },

  updateMode(
    id: number,
    mode: SpedRuleOperationalMode,
    reason?: string,
    token?: string | null,
  ) {
    return api<SpedRuleDetail>(`${BASE}/${id}/mode`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify({ mode, reason }),
    });
  },

  testRun(
    id: number,
    payload: { arquivoAnaliseId: number; versionId?: number },
    token?: string | null,
  ) {
    return api<SpedRuleTestRunResponse>(`${BASE}/${id}/test-run`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
  },

  listExceptions(id: number, token?: string | null) {
    return api<SpedRuleException[]>(`${BASE}/${id}/exceptions`, {
      headers: authHeaders(token),
    });
  },

  createException(
    id: number,
    payload: {
      name: string;
      description?: string;
      field: EditablePredicateFieldPath;
      operator: SpedRuleExceptionOperator;
      value?: string | number;
      values?: Array<string | number>;
      active?: boolean;
      order?: number;
    },
    token?: string | null,
  ) {
    return api<SpedRuleException>(`${BASE}/${id}/exceptions`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
  },

  updateException(
    id: number,
    exceptionId: number,
    payload: {
      name?: string;
      description?: string;
      field?: EditablePredicateFieldPath;
      operator?: SpedRuleExceptionOperator;
      value?: string | number;
      values?: Array<string | number>;
      active?: boolean;
      order?: number;
    },
    token?: string | null,
  ) {
    return api<SpedRuleException>(`${BASE}/${id}/exceptions/${exceptionId}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
  },

  updateExceptionActive(
    id: number,
    exceptionId: number,
    active: boolean,
    token?: string | null,
  ) {
    return api<SpedRuleException>(
      `${BASE}/${id}/exceptions/${exceptionId}/active`,
      {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ active }),
      },
    );
  },

  deleteException(id: number, exceptionId: number, token?: string | null) {
    return api<{ id: number; deleted: boolean }>(
      `${BASE}/${id}/exceptions/${exceptionId}`,
      {
        method: "DELETE",
        headers: authHeaders(token),
      },
    );
  },

  listArquivos(
    params: {
      initialDate: string;
      finalDate: string;
    },
    token?: string | null,
  ) {
    const query = new URLSearchParams({
      initialDate: params.initialDate,
      finalDate: params.finalDate,
      page: "1",
      pageSize: "100",
    });

    return api<SpedArquivoAnaliseResponse>(
      `/api/analysis/sped/arquivo?${query.toString()}`,
      {
        headers: authHeaders(token),
      },
    );
  },
};
