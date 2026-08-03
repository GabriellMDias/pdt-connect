export type MobileDeviceStatus = "ACTIVE" | "REVOKED" | "BLOCKED";
export type SortDirection = "asc" | "desc";
export type MobileDeviceSortField =
  | "name"
  | "status"
  | "platform"
  | "appVersion"
  | "registrationSource"
  | "createdAt"
  | "lastSeenAt"
  | "lastSyncAt";

export type AuthorizedStore = {
  id: number;
  name: string;
  authorizedAt: string;
};

export type MobileDeviceListItem = {
  id: string;
  name: string;
  deviceModel: string | null;
  installationIdMasked: string;
  platform: string;
  appVersion: string | null;
  status: MobileDeviceStatus;
  registrationSource: string;
  createdAt: string;
  lastSeenAt: string | null;
  lastSyncAt: string | null;
  authorizedStores: AuthorizedStore[];
};

export type PaginatedMobileDevices = {
  items: MobileDeviceListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type MobileDeviceDetail = MobileDeviceListItem & {
  installationId: string;
  authorizationRevision: number;
  provisionedBy: { id: number; name: string } | null;
  revokedAt: string | null;
  updatedAt: string;
  credentials: {
    total: number;
    active: number;
    expired: number;
    lastIssuedAt: string | null;
    lastRotatedAt: string | null;
    lastReuseIncidentAt: string | null;
  };
  administration: {
    canAdminister: boolean;
    canRevokeSessions: boolean;
  };
};

export type MobileDeviceMutationResult = {
  deviceId: string;
  status: MobileDeviceStatus;
  revokedAt: string | null;
  authorizationRevision: number;
  changed: boolean;
};

export type MobileDeviceAuditEvent = {
  id: string;
  eventType: string;
  label: string;
  summary: string;
  metadata: Record<string, unknown>;
  actor: { id: number; name: string } | null;
  createdAt: string;
};

export type PaginatedMobileDeviceAuditEvents = {
  items: MobileDeviceAuditEvent[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type MobileDeviceFilters = {
  name: string;
  identifier: string;
  status: "" | MobileDeviceStatus;
  storeIds: Array<number | string>;
  platform: string;
  appVersion: string;
  registrationSource: string;
  lastSeenFrom: string;
  lastSeenTo: string;
  lastSyncFrom: string;
  lastSyncTo: string;
};
