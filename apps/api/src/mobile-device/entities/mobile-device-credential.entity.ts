import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class ProvisionedMobileDeviceEntity {
  @ApiProperty({ format: "uuid" })
  deviceId!: string;

  @ApiProperty({ description: "Credencial secreta entregue à instalação para rotação." })
  deviceRefreshToken!: string;

  @ApiProperty({ description: "Chave secreta base64 para os verificadores offline do dispositivo." })
  deviceVerifierKey!: string;

  @ApiProperty({ type: "integer", minimum: 1 })
  authorizationRevision!: number;

  @ApiProperty({ format: "date-time" })
  provisionedAt!: string;
}

export class RotatedMobileDeviceTokenEntity {
  @ApiProperty({ description: "JWT de dispositivo com validade de 15 minutos." })
  deviceAccessToken!: string;

  @ApiProperty({ description: "Próxima credencial secreta da mesma família." })
  deviceRefreshToken!: string;

  @ApiProperty({ format: "date-time" })
  expiresAt!: string;

  @ApiProperty({ type: "integer", minimum: 1 })
  authorizationRevision!: number;
}

export class MobileDeviceMetadataEntity {
  @ApiProperty()
  name!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;

  @ApiProperty()
  changed!: boolean;
}

export class MobileProvisionStoreEntity {
  @ApiProperty({ type: "integer" })
  id!: number;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ type: String, nullable: true })
  storeName!: string | null;

  @ApiProperty({ type: Boolean, nullable: true })
  activeStatus!: boolean | null;

  @ApiProperty()
  cnpj!: string;
}

export class MobileDeviceCredentialErrorEntity {
  @ApiProperty({ oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] })
  message!: string | string[];

  @ApiPropertyOptional({ type: "integer" })
  statusCode?: number;

  @ApiPropertyOptional()
  error?: string;

  @ApiPropertyOptional()
  code?: string;
}
