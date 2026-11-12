import { BadRequestException, Injectable } from '@nestjs/common';
import { BalancoService } from 'src/adm/balanco/balanco.service';
import { ConsumoService } from 'src/adm/consumo/consumo.service';
import { StockWriteOffService } from 'src/adm/stock-write-off/stock-write-off.service';
import { ProducaoService } from 'src/adm/producao/producao.service';
import { TrocaService } from 'src/adm/troca/troca.service';
import { PullMobileSyncCatalogDto } from './dto/pull-mobile-sync-catalog.dto';
import { MobileSyncCatalogPullResponseEntity } from './entities/mobile-sync-catalog.entity';
import { AuthenticatedMobileUser } from './mobile-sync.types';
import { ProductCatalogRevisions } from './product-catalog-revisions';

@Injectable()
export class MobileSyncCatalogService {
  private readonly productRevisions = new ProductCatalogRevisions();

  constructor(
    private readonly trocaService: TrocaService,
    private readonly consumoService: ConsumoService,
    private readonly producaoService: ProducaoService,
    private readonly balancoService: BalancoService,
    private readonly writeOffService: StockWriteOffService,
  ) {}

  async pullCatalog(
    user: AuthenticatedMobileUser,
    dto: PullMobileSyncCatalogDto,
  ): Promise<MobileSyncCatalogPullResponseEntity> {
    switch (dto.domain) {
      case 'stock.products':
      case 'rupture.products': {
        const items = await this.trocaService.listProductsForMobile(dto.storeId);
        const response = {
          domain: dto.domain,
          storeId: dto.storeId,
          syncedAt: new Date().toISOString(),
          total: items.length,
        };
        if (dto.productRevision === undefined) {
          return { ...response, cursor: null, items };
        }

        const { revision, delta } = this.productRevisions.compare(
          dto.storeId, items, dto.productRevision,
        );
        return delta
          ? { ...response, cursor: revision, syncMode: 'delta', ...delta }
          : { ...response, cursor: revision, syncMode: 'full', items };
      }
      case 'exchange.reasons': {
        const items = await this.trocaService.listReasonsForMobile();
        return {
          domain: dto.domain,
          storeId: dto.storeId,
          syncedAt: new Date().toISOString(),
          cursor: null,
          total: items.length,
          items,
        };
      }
      case 'consumption.reasons': {
        const items = await this.consumoService.listReasonsForMobile();
        return {
          domain: dto.domain,
          storeId: dto.storeId,
          syncedAt: new Date().toISOString(),
          cursor: null,
          total: items.length,
          items,
        };
      }
      case 'loss.reasons':
      case 'breakage.reasons': {
        const routine = dto.domain === 'loss.reasons' ? 'loss' : 'breakage';
        await this.writeOffService.assertStorePermission(routine, user.id, dto.storeId);
        const items = await this.writeOffService.listReasonsForMobile(routine);
        return {
          domain: dto.domain,
          storeId: dto.storeId,
          syncedAt: new Date().toISOString(),
          cursor: null,
          total: items.length,
          items,
        };
      }
      case 'production.recipes': {
        const items = await this.producaoService.listRecipesForMobile(dto.storeId);
        return {
          domain: dto.domain,
          storeId: dto.storeId,
          syncedAt: new Date().toISOString(),
          cursor: null,
          total: items.length,
          items,
        };
      }
      case 'balance.headers': {
        const items = await this.balancoService.listHeadersForMobile(dto.storeId);
        return {
          domain: dto.domain,
          storeId: dto.storeId,
          syncedAt: new Date().toISOString(),
          cursor: null,
          total: items.length,
          items,
        };
      }
      default:
        throw new BadRequestException(`Catálogo mobile não suportado: ${dto.domain}.`);
    }
  }
}
