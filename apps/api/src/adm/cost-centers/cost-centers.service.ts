import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { CreateCostCenterDto } from './dto/create-cost-center.dto';
import { UpdateCostCenterDto } from './dto/update-cost-center.dto';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { PgService } from 'src/db/pg/pg.service';
import { CostCenterVr } from './entities/cost-center-vr.entity';
import { CostCenterTypeItemDto, CreateCostCenterTypeDto } from './dto/create-cost-center-type.dto';
import { UpdateCostCenterTypeDto } from './dto/update-cost-center-type.dto';
import { CostCenter, Prisma } from '@prisma/client';
import { CostCenterTypeVr, CostCenterTypeVrGrouped } from './entities/cost-center-type-vr.entity';
import { SnkApiService } from 'src/snk-api/snk-api.service';
import { CostCenterSnk } from './entities/cost-center-snk.entity';
import { NotificationsService } from 'src/notifications/notifications.service';
import type { PoolClient } from 'pg';
import { nextVrCostCenterTypeId, withManualTypeWrite, withSankhyaImport } from './cost-center-vr-locks';
import { assertSankhyaCopy, copyOrResumeSankhyaType, levelThreeCenterJoin } from './cost-center-vr-import';
import {
  checkManualCreation, checkManualHeader, completeManualReceipt, findManualReceipt, manualTypeRequest, reserveManualReceipt,
  startManualReceipt,
  type ManualTypeAttempt, type ManualTypeHeader, type ManualTypeRequest,
} from './manual-type-receipts';

const completeVrCenter = `nivel = 3 AND centrocusto1 IS NOT NULL
  AND centrocusto2 IS NOT NULL AND centrocusto3 IS NOT NULL`;

@Injectable()
export class CostCentersService {
  constructor(
    private prisma: PrismaService,
    private pg: PgService,
    private snk: SnkApiService,
    private notificationsService: NotificationsService,
  ) {}

  async createCostCenter(createCostCenterDto: CreateCostCenterDto): Promise<CostCenter> {
    return this.prisma.costCenter.create({data: createCostCenterDto});
  }

  async findAllCostCenters(): Promise<CostCenter[]> {
    return this.prisma.costCenter.findMany();
  }

  async findOneCostCenter(id: number): Promise<CostCenter | null> {
    return this.prisma.costCenter.findUnique({where: {id}});
  }

  async updateCostCenter(id: number, updateCostCenterDto: UpdateCostCenterDto): Promise<CostCenter> {
    return this.prisma.costCenter.update({
      where: { id },
      data: updateCostCenterDto
    });
  }

  async removeCostCenter(id: number) {
    return this.prisma.costCenter.delete({where: {id}});
  }

  async getCostCenterFromVR(client: Pick<PoolClient, 'query'> = this.pg.pool) {
    try {
      const costCentersFromVrQuery = `
              SELECT 
                id,
                descricao AS description,
                CASE
                  WHEN id_situacaocadastro = 1 THEN true
                  ELSE false
                END AS "activeStatus"
              FROM centrocusto WHERE nivel = 3;
      `

      const costCentersFromVrResult = await client.query<CostCenterVr>(costCentersFromVrQuery)

      for(const costCenterFromVr of costCentersFromVrResult.rows) {
        await this.prisma.costCenter.upsert({
          where: {id: costCenterFromVr.id},
          update: { description: costCenterFromVr.description, activeStatus: costCenterFromVr.activeStatus},
          create: {
            id: costCenterFromVr.id,
            description: costCenterFromVr.description, 
            activeStatus: costCenterFromVr.activeStatus
          }
        })
      }

      return costCentersFromVrResult.rows
    } catch (error) {
      console.error('An error ocurred when updating cost centers: ', error)

      throw new InternalServerErrorException('Failed to cost centers')
    }
  }

  async getCostCenterTypeFromVR(client: Pick<PoolClient, 'query'> = this.pg.pool) {
    try {
      const costCenterTypesFromVrQuery = `
        select 
          tcc.id as id_costcentertype_vr,
          tcc.descricao as description,
          CASE WHEN tcc.id_situacaocadastro = 1 THEN true ELSE false END as "activeStatus",
          cc.id as "costCenterId",
          cci.id_loja as "storeId",
          cci.percentual as percentage
        from tipocentrocusto tcc
        left join centrocustoitem cci on cci.id_centrocusto = tcc.id
        ${levelThreeCenterJoin}
        order by tcc.id;
      `
      const costCenterTypesFromVrResult = await client.query<CostCenterTypeVr>(costCenterTypesFromVrQuery)

      const costCenterTypesFromVrGrouped: CostCenterTypeVrGrouped[] = Object.values(
        costCenterTypesFromVrResult.rows.reduce((acc: Record<number, any>, item: CostCenterTypeVr) => {
          const key = item.id_costcentertype_vr;
      
          if (!acc[key]) {
            acc[key] = {
              id_costcentertype_vr: item.id_costcentertype_vr,
              description: item.description,
              activeStatus: item.activeStatus,
              items: []
            };
          }
      
          acc[key].items.push({
            costCenterId: item.costCenterId,
            storeId: item.storeId,
            percentage: item.percentage
          });
      
          return acc;
        }, {} as Record<number, any>)
      );

      for(const costCenterTypeFromVr of costCenterTypesFromVrGrouped) {
        const costCenterType = await this.prisma.costCenterType.upsert({
          where: {id_costcentertype_vr: costCenterTypeFromVr.id_costcentertype_vr},
          update: {
            description: costCenterTypeFromVr.description,
            activeStatus: costCenterTypeFromVr.activeStatus
          },
          create: {
            id_costcentertype_vr: costCenterTypeFromVr.id_costcentertype_vr,
            description: costCenterTypeFromVr.description,
            activeStatus: costCenterTypeFromVr.activeStatus,
            verified: false,
            useParticipationStore: false,
            useParticipationCostCenter: false
          }
        })

        for(const costCenterTypeItemFromVr of costCenterTypeFromVr.items) {
          const existingItem = await this.prisma.costCenterTypeItem.findFirst({
            where: {
              costCenterTypeId: costCenterType.id,
              costCenterId: costCenterTypeItemFromVr.costCenterId,
              storeId: costCenterTypeItemFromVr.storeId
            }
          });

          if (existingItem) {
            await this.prisma.costCenterTypeItem.update({
              where: { id: existingItem.id },
              data: {
                percentage: costCenterTypeItemFromVr.percentage,
                participation: false
              }
            });
            continue;
          }

          await this.prisma.costCenterTypeItem.create({
            data: {
              costCenterTypeId: costCenterType.id,
              costCenterId: costCenterTypeItemFromVr.costCenterId,
              storeId: costCenterTypeItemFromVr.storeId,
              percentage: costCenterTypeItemFromVr.percentage,
              participation: false
            }
          });
        }
      }

      return costCenterTypesFromVrGrouped
    } catch (error) {
      console.error('An error ocurred when updating cost center types: ', error)

      throw new InternalServerErrorException('Failed to cost center types')
    }
  }

  async getCostCenterFromSankhya() {
    const sql = `SELECT
        CODCENCUS,
        DESCRCENCUS
    FROM TSICUS WHERE CODCENCUSPAI = 201300 AND ATIVO = 'S'`;

    const centers = await this.snk.executeQueryTyped<CostCenterSnk>(sql);
    if (!centers.length) return [];

    // Keep an already-synchronized batch independent of VRMaster availability.
    const linkedCodes = await this.linkedSankhyaCodes();
    if (centers.every(center => linkedCodes.has(center.CODCENCUS))) return [];

    return withSankhyaImport(this.pg, session => this.importSankhyaCenters(session, centers));
  }

  private async linkedSankhyaCodes() {
    const existing = await this.prisma.costCenterType.findMany({ select: { codcencus_sankhya: true } });
    return new Set(existing.map(row => row.codcencus_sankhya));
  }

  private async importSankhyaCenters(session: PoolClient, centers: CostCenterSnk[]) {
    // Re-read after waiting for any concurrent Web or scheduled import.
    const linkedCodes = await this.linkedSankhyaCodes();
    const imported: CostCenterSnk[] = [];

    for (const center of centers) {
      if (linkedCodes.has(center.CODCENCUS)) continue;
      const receipt = await copyOrResumeSankhyaType(this.pg, session, center);
      const vrId = receipt.vr_type_id;
      const where = { id_costcentertype_vr: vrId };
      const local = await this.prisma.costCenterType.findUnique({ where, select: { codcencus_sankhya: true } });
      if (local?.codcencus_sankhya != null && local.codcencus_sankhya !== center.CODCENCUS) {
        throw new ConflictException('O tipo de rateio já está vinculado a outro código Sankhya.');
      }

      // Reuse the lock owner even when all other pool connections are waiting.
      await this.getCostCenterFromVR(session);
      await this.getCostCenterTypeFromVR(session);
      // A refresh can take long enough for another VRMaster writer to edit the copy.
      await assertSankhyaCopy(session, center, receipt);

      const result = await this.prisma.$transaction(async (tx) => {
        // A manual edit or a second session after a disconnect may win this race.
        const { count } = await tx.costCenterType.updateMany({
          where: { ...where, codcencus_sankhya: null },
          data: { codcencus_sankhya: center.CODCENCUS },
        });
        if (count === 0) {
          const current = await tx.costCenterType.findUniqueOrThrow({ where });
          if (current.codcencus_sankhya === center.CODCENCUS) return null;
          throw new ConflictException('O tipo de rateio já está vinculado a outro código Sankhya.');
        }
        const notification = await this.saveCostCenterTypeNotification(tx, vrId, center.DESCRCENCUS);
        return { notification };
      });
      linkedCodes.add(center.CODCENCUS);
      if (!result) continue;
      if (result.notification) this.notificationsService.dispatchCreated(result.notification);
      imported.push(center);
    }

    return imported;
  }

  async createCostCenterType(createCostCenterTypeDto: CreateCostCenterTypeDto, attempt?: ManualTypeAttempt) {
    const { costCenterTypeItems, ...data } = createCostCenterTypeDto;

    this.validateCostCenterTypeItems(costCenterTypeItems);
    const request = attempt && manualTypeRequest(createCostCenterTypeDto, attempt);

    const header = {
      description: data.description,
      activeStatus: data.activeStatus,
      hasPercentage: this.hasPercentageRateio(costCenterTypeItems),
    };
    const existingVrId = data.id_costcentertype_vr;
    const vrId = existingVrId ?? await this.createCostCenterTypeInVr(header, costCenterTypeItems, request);

    const { result, notice } = await withManualTypeWrite(this.pg, vrId, async session => {
      let result = request && await checkManualCreation(session, this.prisma, request, vrId, header);
      if (!result) {
        // A reservation may have waited for the type lock or survived an earlier interruption.
        await this.assertVrCenters(session, costCenterTypeItems);
        if (request) await startManualReceipt(session, request, vrId);
        result = await this.prisma.costCenterType.create({
          data: {
            ...data,
            activeStatus: data.activeStatus ?? true,
            id_costcentertype_vr: vrId,
            costCenterTypeItems: { create: costCenterTypeItems },
            pendingNotification: request && { create: { requestId: request.key } },
          },
        });

        // A reused header must not change if PDT rejects the creation (e.g. duplicate ID).
        await this.syncCostCenterTypeToVr(session, vrId, existingVrId ? header : {}, costCenterTypeItems,
          request && { request, pdtId: result.id, header });
      }

      // Both the successful ERP write and a verified replay can finish the same pending notice.
      const notice = request && await this.completeManualNotification(request.key, result.id, result.description);
      return { result, notice };
    });

    const notification = request ? notice : await this.saveCostCenterTypeNotification(this.prisma, result.id, data.description);
    if (notification) this.notificationsService.dispatchCreated(notification);

    return result;
  }

  async updateCostCenterType(id: number, updateCostCenterTypeDto: UpdateCostCenterTypeDto) {
    const { costCenterTypeItems, expectedVrTypeId, ...data } = updateCostCenterTypeDto;
    const costCenterType = await this.prisma.costCenterType.findUnique({
      where: { id }, select: { id_costcentertype_vr: true },
    });

    if (!costCenterType) {
      throw new NotFoundException(`Cost center type with ${id} does not exist.`);
    }

    if (costCenterTypeItems) {
      this.validateCostCenterTypeItems(costCenterTypeItems);
    }

    const vrId = costCenterType.id_costcentertype_vr;
    const staleLink = 'O vínculo com o VRMaster mudou. Atualize a listagem e abra a edição novamente.';
    if (expectedVrTypeId !== undefined && expectedVrTypeId !== vrId) throw new ConflictException(staleLink);

    const hasLink = data.id_costcentertype_vr !== undefined;
    const sync = data.activeStatus !== undefined || !!data.description || !!costCenterTypeItems;
    if (hasLink && data.id_costcentertype_vr !== vrId && (sync || data.description !== undefined)) {
      throw new ConflictException('Troque o vínculo com o VRMaster separadamente da descrição, situação e itens.');
    }

    const saveLocal = () => this.prisma.$transaction(async (tx) => {
      // The link may have changed while waiting for the VR session. Check it before deleting any items.
      if (sync || hasLink || expectedVrTypeId !== undefined) {
        const [current] = await tx.$queryRaw<{ id_costcentertype_vr: number }[]>`
          SELECT id_costcentertype_vr FROM "CostCenterType" WHERE id = ${id} FOR UPDATE
        `;
        if (!current) throw new NotFoundException(`Cost center type with ${id} does not exist.`);
        if (current.id_costcentertype_vr !== vrId) throw new ConflictException(staleLink);
      }
      if (costCenterTypeItems) {
        await tx.costCenterTypeItem.deleteMany({ where: { costCenterTypeId: id } });
      }

      return tx.costCenterType.update({
        where: { id },
        data: {
          ...data,
          costCenterTypeItems: costCenterTypeItems
            ? {
                create: costCenterTypeItems,
              }
            : undefined,
        },
      });
    });

    if (!sync && !hasLink) return saveLocal();

    return withManualTypeWrite(this.pg, vrId, async session => {
      if (costCenterTypeItems) await this.assertVrCenters(session, costCenterTypeItems);
      const result = await saveLocal();
      if (!sync) return result;
      await this.syncCostCenterTypeToVr(session, vrId, {
        activeStatus: data.activeStatus,
        description: data.description,
        hasPercentage: costCenterTypeItems ? this.hasPercentageRateio(costCenterTypeItems) : undefined,
      }, costCenterTypeItems);
      return result;
    });
  }

  async removeCostCenterType(id: number) {
    return this.prisma.costCenterType.delete({where: {id}});
  }

  async findAllCostCenterTypes(): Promise<Prisma.CostCenterTypeGetPayload<{include: {costCenterTypeItems: true}}>[] > {
    return this.prisma.costCenterType.findMany({
      include: {
        costCenterTypeItems: true
      }
    });
  }

  async findOneCostCenterType(id: number) {
    return this.prisma.costCenterType.findUnique({where: {id}});
  }

  private validateCostCenterTypeItems(costCenterTypeItems: CostCenterTypeItemDto[]) {
    if (!costCenterTypeItems || costCenterTypeItems.length === 0) {
      throw new BadRequestException('É necessário informar itens de rateio.');
    }

    costCenterTypeItems.forEach((item) => {
      if (!item.costCenterId || !item.storeId) {
        throw new BadRequestException('Centro de custo e loja são obrigatórios nos itens de rateio.');
      }
    });

    const hasPercentage = this.hasPercentageRateio(costCenterTypeItems);
    const hasNullPercentage = costCenterTypeItems.some((item) => item.percentage === null || item.percentage === undefined);

    if (hasPercentage && hasNullPercentage) {
      throw new BadRequestException('O rateio deve ser totalmente por percentual ou totalmente por participação.');
    }

    if (!hasPercentage) {
      const hasInvalidParticipation = costCenterTypeItems.some(
        (item) => item.participation === null || item.participation === undefined
      );

      if (hasInvalidParticipation) {
        throw new BadRequestException('Informe participação em todos os itens do rateio.');
      }

      return;
    }

    const total = costCenterTypeItems.reduce((acc, item) => acc + (item.percentage ?? 0), 0);
    const roundedTotal = Math.round((total + Number.EPSILON) * 100) / 100;

    if (roundedTotal !== 100) {
      throw new BadRequestException('A soma dos percentuais deve ser 100%.');
    }
  }

  private hasPercentageRateio(costCenterTypeItems: CostCenterTypeItemDto[]) {
    return costCenterTypeItems.some((item) => item.percentage !== null && item.percentage !== undefined);
  }

  private async assertVrCenters(client: PoolClient, items: CostCenterTypeItemDto[]) {
    const ids = [...new Set(items.map(item => item.costCenterId))];
    const { rows } = await client.query<{ id: number }>(`
      SELECT id FROM centrocusto WHERE id = ANY($1::integer[]) AND ${completeVrCenter}
    `, [ids]);
    const available = new Set(rows.map(row => row.id));
    const index = items.findIndex(item => item.costCenterId == null || !available.has(item.costCenterId));
    if (index !== -1) {
      throw new ConflictException(`O centro do item ${index + 1} não tem correspondência de nível 3 no VRMaster. Confira o cadastro.`);
    }
  }

  private async createCostCenterTypeInVr({
    description,
    activeStatus,
    hasPercentage,
  }: ManualTypeHeader, items: CostCenterTypeItemDto[], request?: ManualTypeRequest) {
    return this.pg.transaction(async (client) => {
      const newId = await nextVrCostCenterTypeId(client);
      if (request) {
        const receipt = await findManualReceipt(client, request);
        if (receipt) return receipt.vr_type_id;
      }
      await this.assertVrCenters(client, items);
      const status = activeStatus === false ? 0 : 1;
      await client.query(`
        INSERT INTO tipocentrocusto (id, descricao, id_situacaocadastro, id_grupoeconomico, utilizapercentual)
        VALUES ($1, $2, $3, 1, $4)
      `, [newId, description, status, hasPercentage]);
      if (request) await reserveManualReceipt(client, request, newId);
      return newId;
    });
  }

  private async syncCostCenterTypeToVr(
    session: PoolClient,
    costCenterTypeVrId: number,
    {
      description,
      activeStatus,
      hasPercentage,
    }: {
      description?: string;
      activeStatus?: boolean | null;
      hasPercentage?: boolean;
    },
    items?: CostCenterTypeItemDto[],
    creation?: { request: ManualTypeRequest; pdtId: number; header: ManualTypeHeader },
  ) {
    const fields: string[] = [];
    const params: Array<string | number | boolean> = [];

    if (description !== undefined) {
      params.push(description);
      fields.push(`descricao = $${params.length}`);
    }

    if (activeStatus !== undefined) {
      params.push(activeStatus === false ? 0 : 1);
      fields.push(`id_situacaocadastro = $${params.length}`);
    }

    if (hasPercentage !== undefined) {
      params.push(hasPercentage);
      fields.push(`utilizapercentual = $${params.length}`);
    }

    await this.pg.transaction(async client => {
      if (creation) {
        await checkManualHeader(client, costCenterTypeVrId, creation.header, 'insert');
      } else if (fields.length) {
        params.push(costCenterTypeVrId);
        await client.query(`update tipocentrocusto set ${fields.join(', ')} where id = $${params.length}`, params);
      }
      if (items) {
        if (!creation) await client.query('delete from centrocustoitem where id_centrocusto = $1', [costCenterTypeVrId]);
        await this.insertCostCenterTypeItemsToVr(client, costCenterTypeVrId, items);
      }
      if (creation) await completeManualReceipt(client, creation.request, costCenterTypeVrId, creation.pdtId);
    }, session);
  }

  private async insertCostCenterTypeItemsToVr(client: PoolClient, costCenterTypeVrId: number, costCenterTypeItems: CostCenterTypeItemDto[]) {
    // Keep one INSERT per item, including repeated centers. Read the mapping in the write itself.
    for (const [index, item] of costCenterTypeItems.entries()) {
      const { rowCount } = await client.query(`
        INSERT INTO centrocustoitem (id_centrocusto, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual)
        SELECT $1, centrocusto1, centrocusto2, centrocusto3, $3, $4
        FROM centrocusto WHERE id = $2 AND ${completeVrCenter}
      `, [costCenterTypeVrId, item.costCenterId, item.storeId, item.percentage ?? 0]);
      if (rowCount !== 1) {
        throw new ConflictException(`O PDT foi salvo, mas o VRMaster não confirmou o item ${index + 1}. Confira o centro de nível 3 e edite o rateio salvo.`);
      }
    }
  }

  private async completeManualNotification(requestId: string, costCenterTypeId: number, description: string) {
    try {
      return await this.prisma.$transaction(async tx => {
        // Rollback restores the claim if saving the notification or its recipients fails.
        const { count } = await tx.pendingCostCenterTypeNotification.deleteMany({
          where: { costCenterTypeId, requestId },
        });
        if (count === 0) return null;
        return this.saveCostCenterTypeNotification(tx, costCenterTypeId, description);
      });
    } catch (cause) {
      throw new InternalServerErrorException(
        'O rateio foi salvo, mas não foi possível confirmar o aviso. Reenvie os mesmos dados sem fechar o formulário.',
        { cause },
      );
    }
  }

  private async saveCostCenterTypeNotification(
    db: Prisma.TransactionClient,
    costCenterTypeId: number,
    costCenterTypeDesc: string,
  ) {
    const rows = await db.user.findMany({
      where: { notifyCostCenterType: true, activeStatus: true },
      select: { id: true },
    });

    const admin = await db.user.findUnique({ where: { id: 0 }, select: { id: true } });
    const userIds = Array.from(new Set([...(admin ? [admin.id] : []), ...rows.map((row) => row.id)]));

    return this.notificationsService.saveCostCenterTypeCreated(db, costCenterTypeId, costCenterTypeDesc, userIds);
  }
}
