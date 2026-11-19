import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  Max,
  Min,
} from "class-validator";

function parseProductIds(value: unknown) {
  return Array.isArray(value) ? value.map((item) => Number(item)) : value;
}

export class ProductListingItemsBatchDto {
  @ApiProperty({
    type: "array",
    items: { type: "integer", minimum: 1, maximum: 2_147_483_647 },
    minItems: 1,
    maxItems: 1000,
    uniqueItems: true,
  })
  @Transform(({ value }) => parseProductIds(value))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(2_147_483_647, { each: true })
  productIds!: number[];
}

export class UpdateProductListingHighlightDto {
  @ApiProperty()
  @IsBoolean()
  highlight!: boolean;
}
