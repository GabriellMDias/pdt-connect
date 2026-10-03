import { ApiProperty } from "@nestjs/swagger";

export class IntegrationGrantEntity {
  @ApiProperty() code: string;
  @ApiProperty({ description: "Existe grant com storeId=null" })
  global: boolean;
  @ApiProperty({ type: [Number] }) stores: number[];
  @ApiProperty() useStorePermission: boolean;
}

export class IntegrationUserEntity {
  @ApiProperty() id: number;
  @ApiProperty() name: string;
  @ApiProperty() email: string;
  @ApiProperty() activeStatus: boolean;
  @ApiProperty() mobileEnabled: boolean;
  @ApiProperty() codigoUsuarioVrMaster: number;
}

export class IntegrationAuthorizationEntity {
  @ApiProperty() superAdmin: boolean;
  @ApiProperty({ type: [IntegrationGrantEntity] })
  permissions: IntegrationGrantEntity[];
}

export class IntegrationIdentityEntity {
  @ApiProperty({ enum: [1] }) contractVersion: number;
  @ApiProperty() issuer: string;
  @ApiProperty({ format: "uuid" }) subject: string;
  @ApiProperty() audience: string;
  @ApiProperty() authenticated: boolean;
  @ApiProperty({ format: "date-time" }) evaluatedAt: string;
  @ApiProperty({ type: IntegrationUserEntity }) user: IntegrationUserEntity;
  @ApiProperty({ type: IntegrationAuthorizationEntity })
  authorization: IntegrationAuthorizationEntity;
}

export class IntegrationTokenEntity {
  @ApiProperty() accessToken: string;
  @ApiProperty({ enum: ["Bearer"] }) tokenType: string;
  @ApiProperty({ example: 300 }) expiresIn: number;
  @ApiProperty({ enum: ["identity:read"] }) scope: string;
}

export class IntegrationRequestEntity {
  @ApiProperty() clientId: string;
  @ApiProperty() clientName: string;
  @ApiProperty() issuer: string;
}

export class IntegrationCallbackEntity {
  @ApiProperty() redirectUrl: string;
}

export class IntegrationRevocationEntity {
  @ApiProperty() revoked: boolean;
}
