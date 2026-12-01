import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  getSchemaPath,
} from "@nestjs/swagger";
import { MobileDeviceStatus } from "@prisma/client";

export class MobileDeviceAdminErrorEntity {
  @ApiProperty({
    oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
  })
  message!: string | string[];

  @ApiPropertyOptional({ type: "integer" })
  statusCode?: number;

  @ApiPropertyOptional()
  error?: string;

  @ApiPropertyOptional({
    enum: [
      "device_authorization_revision_conflict",
      "device_status_conflict",
      "device_not_active",
      "blocked_device_requires_explicit_authorization",
    ],
  })
  code?: string;

  @ApiPropertyOptional({ enum: MobileDeviceStatus })
  currentStatus?: string;

  @ApiPropertyOptional({ type: "integer", minimum: 1 })
  currentAuthorizationRevision?: number;
}

export class MobileDeviceAuthorizedStoreEntity {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  name!: string;

  @ApiProperty({ format: "date-time" })
  authorizedAt!: string;
}

export class MobileDeviceListItemEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  deviceModel!: string | null;

  @ApiProperty()
  installationIdMasked!: string;

  @ApiProperty()
  platform!: string;

  @ApiProperty({ type: String, nullable: true })
  appVersion!: string | null;

  @ApiProperty({ enum: MobileDeviceStatus })
  status!: string;

  @ApiProperty()
  registrationSource!: string;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  lastSeenAt!: string | null;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  lastSyncAt!: string | null;

  @ApiProperty({ type: MobileDeviceAuthorizedStoreEntity, isArray: true })
  authorizedStores!: MobileDeviceAuthorizedStoreEntity[];
}

export class PaginatedMobileDevicesEntity {
  @ApiProperty({ type: MobileDeviceListItemEntity, isArray: true })
  items!: MobileDeviceListItemEntity[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  totalPages!: number;
}

export class MobileDeviceProvisionerEntity {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  name!: string;
}

export class MobileDeviceCredentialSummaryEntity {
  @ApiProperty()
  total!: number;

  @ApiProperty()
  active!: number;

  @ApiProperty()
  expired!: number;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  lastIssuedAt!: string | null;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  lastRotatedAt!: string | null;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  lastReuseIncidentAt!: string | null;
}

export class MobileDeviceAdministrationEntity {
  @ApiProperty()
  canAdminister!: boolean;

  @ApiProperty()
  canRevokeSessions!: boolean;
}

@ApiExtraModels(MobileDeviceProvisionerEntity)
export class MobileDeviceDetailEntity extends MobileDeviceListItemEntity {
  @ApiProperty({ format: "uuid" })
  installationId!: string;

  @ApiProperty({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(MobileDeviceProvisionerEntity) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  provisionedBy!: MobileDeviceProvisionerEntity | null;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  revokedAt!: string | null;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;

  @ApiProperty()
  authorizationRevision!: number;

  @ApiProperty({ type: MobileDeviceCredentialSummaryEntity })
  credentials!: MobileDeviceCredentialSummaryEntity;

  @ApiProperty({ type: MobileDeviceAdministrationEntity })
  administration!: {
    canAdminister: boolean;
    canRevokeSessions: boolean;
  };
}

export class MobileDeviceMutationResultEntity {
  @ApiProperty({ format: "uuid" })
  deviceId!: string;

  @ApiProperty({ enum: MobileDeviceStatus })
  status!: string;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  revokedAt!: string | null;

  @ApiProperty()
  authorizationRevision!: number;

  @ApiProperty()
  changed!: boolean;
}

export class MobileDeviceAuditActorEntity {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  name!: string;
}

@ApiExtraModels(MobileDeviceAuditActorEntity)
export class MobileDeviceAuditEventEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  eventType!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty()
  summary!: string;

  @ApiProperty({ type: Object })
  metadata!: Record<string, unknown>;

  @ApiProperty({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(MobileDeviceAuditActorEntity) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  actor!: MobileDeviceAuditActorEntity | null;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;
}

export class PaginatedMobileDeviceAuditEventsEntity {
  @ApiProperty({ type: MobileDeviceAuditEventEntity, isArray: true })
  items!: MobileDeviceAuditEventEntity[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  totalPages!: number;
}
