import { Transform, Type } from "class-transformer";
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { trimText } from "./mobile-device-admin-action.dto";

function normalizeStoreIds(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return Array.from(
    new Set(
      value.map((item) => Number(item)),
    ),
  ).sort((left, right) => left - right);
}

export class UpdateMobileDeviceStoresDto {
  @ApiProperty({ type: Number, isArray: true, example: [1, 5] })
  @Transform(({ value }) => normalizeStoreIds(value))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(2_147_483_647, { each: true })
  storeIds!: number[];

  @ApiProperty({
    minLength: 3,
    maxLength: 300,
    example: "Aparelho transferido para a operação das lojas selecionadas.",
  })
  @Transform(({ value }) => trimText(value))
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  @Matches(/^[^\u0000-\u001F\u007F]+$/, {
    message: "reason não pode conter caracteres de controle.",
  })
  reason!: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  expectedAuthorizationRevision?: number;
}
