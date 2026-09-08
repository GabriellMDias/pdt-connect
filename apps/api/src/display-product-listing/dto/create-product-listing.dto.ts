import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { DisplayProductListingStatus } from "@prisma/client";
import { Transform, Type } from "class-transformer";
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export class CreateProductListingDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  storeId!: number;

  @ApiProperty()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description!: string;

  @ApiPropertyOptional({
    enum: DisplayProductListingStatus,
    default: DisplayProductListingStatus.ACTIVE,
  })
  @IsOptional()
  @IsEnum(DisplayProductListingStatus)
  status: DisplayProductListingStatus = DisplayProductListingStatus.ACTIVE;
}
