import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';

export class PullMobileSyncCatalogDto {
  @IsIn(['rupture.products', 'stock.products', 'exchange.reasons', 'consumption.reasons', 'production.recipes', 'balance.headers'])
  @ApiProperty({ enum: ['rupture.products', 'stock.products', 'exchange.reasons', 'consumption.reasons', 'production.recipes', 'balance.headers'] })
  domain: 'rupture.products' | 'stock.products' | 'exchange.reasons' | 'consumption.reasons' | 'production.recipes' | 'balance.headers';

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
