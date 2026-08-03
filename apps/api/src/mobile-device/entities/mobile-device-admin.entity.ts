import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class MobileDeviceAuthorizedStoreEntity {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  authorizedAt!: string;
}

export class MobileDeviceListItemEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional()
  deviceModel!: string | null;

  @ApiProperty()
  installationIdMasked!: string;

  @ApiProperty()
  platform!: string;

  @ApiPropertyOptional()
  appVersion!: string | null;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  registrationSource!: string;

  @ApiProperty()
  createdAt!: string;

  @ApiPropertyOptional()
  lastSeenAt!: string | null;

  @ApiPropertyOptional()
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

  @ApiPropertyOptional()
  lastIssuedAt!: string | null;

  @ApiPropertyOptional()
  lastRotatedAt!: string | null;

  @ApiPropertyOptional()
  lastReuseIncidentAt!: string | null;
}

export class MobileDeviceDetailEntity extends MobileDeviceListItemEntity {
  @ApiProperty({ format: "uuid" })
  installationId!: string;

  @ApiPropertyOptional({ type: MobileDeviceProvisionerEntity })
  provisionedBy!: MobileDeviceProvisionerEntity | null;

  @ApiPropertyOptional()
  revokedAt!: string | null;

  @ApiProperty()
  updatedAt!: string;

  @ApiProperty()
  authorizationRevision!: number;

  @ApiProperty({ type: MobileDeviceCredentialSummaryEntity })
  credentials!: MobileDeviceCredentialSummaryEntity;

  @ApiProperty({
    example: { canAdminister: true, canRevokeSessions: false },
  })
  administration!: {
    canAdminister: boolean;
    canRevokeSessions: boolean;
  };
}

export class MobileDeviceMutationResultEntity {
  @ApiProperty({ format: "uuid" })
  deviceId!: string;

  @ApiProperty()
  status!: string;

  @ApiPropertyOptional()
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

  @ApiPropertyOptional({ type: MobileDeviceAuditActorEntity })
  actor!: MobileDeviceAuditActorEntity | null;

  @ApiProperty()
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
