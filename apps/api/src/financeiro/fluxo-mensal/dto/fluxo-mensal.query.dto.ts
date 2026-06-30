import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  Matches,
  Min,
  ValidateIf,
} from "class-validator";

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseStoreIds(value: unknown): number[] {
  if (value === undefined || value === null || value === "") {
    return [];
  }

  const rawValues = Array.isArray(value) ? value : [value];
  return rawValues
    .flatMap((item) => String(item).split(","))
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => Number(item));
}

export class FluxoMensalQueryDto {
  @ApiPropertyOptional({
    type: [Number],
    example: [1, 2, 3],
    description:
      "IDs das lojas. Aceita valores repetidos ou separados por virgula.",
  })
  @Transform(({ value }) => parseStoreIds(value))
  @ValidateIf(
    (object: FluxoMensalQueryDto, value: unknown) =>
      value !== undefined || object.storeId === undefined,
  )
  @IsArray({ message: "storeIds deve ser uma lista de lojas." })
  @ArrayNotEmpty({ message: "Informe pelo menos uma loja em storeIds." })
  @IsInt({
    each: true,
    message: "Todos os valores de storeIds devem ser numeros inteiros.",
  })
  @Min(1, {
    each: true,
    message: "Todos os valores de storeIds devem ser maiores que zero.",
  })
  storeIds?: number[];

  @ApiPropertyOptional({
    example: 1,
    description: "ID de loja legado. Use storeIds em novas integracoes.",
    deprecated: true,
  })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt({ message: "storeId deve ser um numero inteiro." })
  @Min(1, { message: "storeId deve ser maior que zero." })
  storeId?: number;

  @ApiProperty({
    example: "2026-02-04",
    description: "Data inicial no formato YYYY-MM-DD",
  })
  @IsNotEmpty({ message: "initialDate e obrigatorio." })
  @Matches(ISO_DATE_ONLY_REGEX, {
    message: "initialDate deve estar no formato YYYY-MM-DD.",
  })
  initialDate!: string;

  @ApiProperty({
    example: "2026-02-19",
    description: "Data final no formato YYYY-MM-DD",
  })
  @IsNotEmpty({ message: "finalDate e obrigatorio." })
  @Matches(ISO_DATE_ONLY_REGEX, {
    message: "finalDate deve estar no formato YYYY-MM-DD.",
  })
  finalDate!: string;
}
