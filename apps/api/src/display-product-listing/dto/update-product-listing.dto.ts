import { ApiPropertyOptional } from "@nestjs/swagger";
import { DisplayProductListingStatus } from "@prisma/client";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export class UpdateProductListingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  storeId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description?: string;

  @ApiPropertyOptional({ enum: DisplayProductListingStatus })
  @IsOptional()
  @IsEnum(DisplayProductListingStatus)
  status?: DisplayProductListingStatus;

  @ApiPropertyOptional({
    description: "Confirma a remoção dos produtos ao trocar a loja da listagem",
  })
  @IsOptional()
  @IsBoolean()
  clearProductsOnStoreChange?: boolean;
}
