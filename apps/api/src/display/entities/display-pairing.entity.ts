import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class InitiatedDisplayPairingEntity {
  @ApiProperty({ format: "uuid" })
  deviceId!: string;

  @ApiProperty({
    format: "uuid",
    description:
      "Alias legado do deviceId enquanto o pareamento está pendente.",
  })
  displayId!: string;

  @ApiProperty({ format: "uuid" })
  deviceIdentifier!: string;

  @ApiProperty({ enum: ["PENDING"] })
  status!: "PENDING";

  @ApiProperty({ pattern: "^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}$" })
  pairingCode!: string;

  @ApiProperty({
    description: "Segredo da sessão de pareamento entregue à TV.",
  })
  pairingToken!: string;

  @ApiProperty({ format: "date-time" })
  expiresAt!: string;

  @ApiProperty({ format: "date-time" })
  serverTime!: string;
}

export class PendingDisplayPairingEntity {
  @ApiProperty({ format: "uuid" })
  deviceId!: string;

  @ApiProperty({ format: "uuid", description: "Alias legado do deviceId." })
  displayId!: string;

  @ApiProperty({ format: "uuid" })
  deviceIdentifier!: string;

  @ApiProperty({ enum: ["PENDING", "EXPIRED"] })
  status!: "PENDING" | "EXPIRED";

  @ApiProperty({ type: Boolean, oneOf: [{ type: "boolean", enum: [false] }] })
  linked!: false;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  expiresAt!: string | null;

  @ApiProperty({ format: "date-time" })
  serverTime!: string;
}

export class LinkedDisplayPairingEntity {
  @ApiProperty({
    format: "uuid",
    description: "ID do Display lógico vinculado.",
  })
  displayId!: string;

  @ApiProperty({ format: "uuid" })
  deviceId!: string;

  @ApiProperty({ format: "uuid" })
  deviceIdentifier!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: ["LINKED"] })
  status!: "LINKED";

  @ApiProperty({ type: Boolean, oneOf: [{ type: "boolean", enum: [true] }] })
  linked!: true;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  linkedAt!: string | null;

  @ApiProperty({
    description:
      "Credencial secreta de dispositivo entregue dentro da janela de pareamento.",
  })
  deviceToken!: string;

  @ApiProperty({ format: "date-time" })
  serverTime!: string;
}

export class DisplayHeartbeatResultEntity {
  @ApiProperty({ enum: ["ok"] })
  status!: "ok";

  @ApiProperty({ format: "date-time" })
  lastSeenAt!: string;

  @ApiProperty({ format: "date-time" })
  lastHeartbeatAt!: string;

  @ApiProperty({ format: "date-time" })
  serverTime!: string;
}

export class DisplayPairingErrorEntity {
  @ApiProperty({
    oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
  })
  message!: string | string[];

  @ApiPropertyOptional({ type: "integer" })
  statusCode?: number;

  @ApiPropertyOptional()
  error?: string;

  @ApiPropertyOptional()
  code?: string;
}
