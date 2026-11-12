import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';

export const MOBILE_CATALOG_DOMAINS = [
  'rupture.products', 'stock.products', 'exchange.reasons', 'consumption.reasons',
  'breakage.reasons', 'loss.reasons', 'production.recipes', 'balance.headers',
] as const;

export class PullMobileSyncCatalogDto {
  @IsIn(MOBILE_CATALOG_DOMAINS)
  @ApiProperty({ enum: [...MOBILE_CATALOG_DOMAINS] })
  domain: typeof MOBILE_CATALOG_DOMAINS[number];

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @ApiProperty({ example: 1 })
  storeId: number;

  @IsOptional()
  @Matches(/^[a-f0-9]{64}$/)
  @ApiPropertyOptional({ type: String, nullable: true })
  productRevision?: string | null;
}
