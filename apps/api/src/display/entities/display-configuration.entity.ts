import { ApiExtraModels, ApiProperty, getSchemaPath } from "@nestjs/swagger";
import { DisplayTheme } from "@prisma/client";

export class DisplayConfigurationStoreEntity {
  @ApiProperty({ type: "integer" })
  id!: number;

  @ApiProperty()
  name!: string;
}

@ApiExtraModels(DisplayConfigurationStoreEntity)
export class DisplayConfigurationEntity {
  @ApiProperty({ type: "integer", nullable: true })
  storeId!: number | null;

  @ApiProperty({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(DisplayConfigurationStoreEntity) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  store!: DisplayConfigurationStoreEntity | null;

  @ApiProperty({ type: String, nullable: true })
  locationState!: string | null;

  @ApiProperty({ type: "integer", nullable: true })
  locationCityCode!: number | null;

  @ApiProperty({ type: String, nullable: true })
  locationCityName!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "Fuso IANA resolvido pela API a partir da localização.",
  })
  timeZone!: string | null;

  @ApiProperty({ type: "integer", minimum: 1 })
  listTransitionSeconds!: number;

  @ApiProperty({ type: "integer", minimum: 1 })
  promoTransitionSeconds!: number;

  @ApiProperty({ enum: DisplayTheme })
  theme!: DisplayTheme;

  @ApiProperty({ type: String, nullable: true })
  footerText!: string | null;

  @ApiProperty()
  verticalLayout!: boolean;

  @ApiProperty()
  showLogo!: boolean;

  @ApiProperty()
  promotionalOnly!: boolean;

  @ApiProperty()
  showNews!: boolean;
}

export class DisplayConfigurationResponseEntity {
  @ApiProperty({
    format: "uuid",
    description: "ID do cadastro lógico autorizado pela credencial da TV.",
  })
  displayId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: "integer", minimum: 1 })
  configurationRevision!: number;

  @ApiProperty({ type: "integer", minimum: 1 })
  contentRevision!: number;

  @ApiProperty({ format: "date-time" })
  serverTime!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;

  @ApiProperty({ type: DisplayConfigurationEntity })
  configuration!: DisplayConfigurationEntity;
}
