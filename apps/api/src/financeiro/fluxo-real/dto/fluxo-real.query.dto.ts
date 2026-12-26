import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsInt,
  Matches,
  Max,
  Min,
} from "class-validator";
import type { FluxoFilters } from "../fluxo-real.types";

function parseStoreIds(value: unknown): number[] {
  const items = Array.isArray(value) ? value : [value];
  return items.flatMap((item: unknown) =>
    typeof item === "string"
      ? item
          .split(",")
          .map((part) => (/^\d+$/.test(part.trim()) ? Number(part) : NaN))
      : [NaN],
  );
}

export class FluxoRealQueryDto implements FluxoFilters {
  @ApiProperty({
    type: [Number],
    example: [1, 2],
    description: "IDs repetidos ou separados por vírgulas.",
  })
  @Transform(({ value }) => parseStoreIds(value))
  @IsArray()
  @ArrayNotEmpty({ message: "Informe pelo menos uma loja." })
  @IsInt({ each: true, message: "Informe códigos de loja inteiros." })
  @Min(1, { each: true })
  @Max(2147483647, { each: true })
  storeIds!: number[];

  @ApiProperty({ format: "date", example: "2025-05-10" })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true }, { message: "Data inicial inválida." })
  initialDate!: string;

  @ApiProperty({ format: "date", example: "2025-05-16" })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true }, { message: "Data final inválida." })
  finalDate!: string;
}
