import { BadRequestException, ConflictException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { PrismaService } from 'src/db/prisma/prisma.service';
import type { CreateCostCenterTypeDto } from './dto/create-cost-center-type.dto';

export type ManualTypeAttempt = { key: string; userId: number };
export type ManualTypeRequest = ManualTypeAttempt & { fingerprint: string };
export type ManualTypeHeader = { description: string; activeStatus?: boolean | null; hasPercentage: boolean };
type Receipt = {
  user_id: number;
  request_sha256: string;
  vr_type_id: number;
  pdt_started_at: Date | null;
  pdt_type_id: number | null;
};

// Fixed field order, including repeated items in input order. Ignore database-generated IDs.
function fingerprint(input: CreateCostCenterTypeDto) {
  const items = input.costCenterTypeItems.map(item => [
    item.costCenterId, item.storeId, item.percentage ?? null, item.participation ?? null,
  ]);
  return createHash('sha256').update(JSON.stringify([
    input.description, input.activeStatus, input.codcencus_sankhya ?? null, input.verified,
    input.useParticipationStore, input.useParticipationCostCenter, items,
  ])).digest('hex');
}

export function manualTypeRequest(input: CreateCostCenterTypeDto, attempt: ManualTypeAttempt): ManualTypeRequest {
  if (!isUUID(attempt.key, '4') || input.id_costcentertype_vr != null) {
    throw new BadRequestException('Idempotency-Key exige UUID v4 e criação com ID automático.');
  }
  return { ...attempt, fingerprint: fingerprint({ ...input, activeStatus: input.activeStatus ?? true }) };
}

export async function findManualReceipt(client: PoolClient, request: ManualTypeRequest) {
  const { rows: [receipt] } = await client.query<Receipt>(`
    SELECT user_id, request_sha256, vr_type_id, pdt_started_at, pdt_type_id
    FROM pdtconnect.manual_cost_center_type_receipts WHERE request_id = $1
  `, [request.key]);
  if (receipt && (receipt.user_id !== request.userId || receipt.request_sha256 !== request.fingerprint)) {
    throw new ConflictException('Esta tentativa de criação já foi usada. Confira a listagem antes de abrir outro cadastro.');
  }
  return receipt;
}

// Called within the transaction that inserts tipocentrocusto, under the ID allocation lock.
export async function reserveManualReceipt(client: PoolClient, request: ManualTypeRequest, vrId: number) {
  const { rowCount } = await client.query(`
    INSERT INTO pdtconnect.manual_cost_center_type_receipts (request_id, user_id, request_sha256, vr_type_id)
    VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING
  `, [request.key, request.userId, request.fingerprint, vrId]);
  if (rowCount !== 1) throw new ConflictException('A chave ou o ID do VRMaster já possui um recibo de criação.');
}

export async function checkManualHeader(
  client: PoolClient, vrId: number, header: ManualTypeHeader, phase: 'start' | 'insert' | 'replay',
) {
  // In the final transaction, read items in a new snapshot after locking the parent.
  if (phase === 'insert') await client.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
  const { rowCount } = await client.query(`
    SELECT 1 FROM tipocentrocusto
    WHERE id = $1 AND descricao = $2 AND id_situacaocadastro = $3
      AND id_grupoeconomico = 1 AND utilizapercentual = $4
    ${phase === 'insert' ? 'FOR UPDATE' : ''}
  `, [vrId, header.description, header.activeStatus === false ? 0 : 1, header.hasPercentage]);
  if (rowCount !== 1) throw new ConflictException('O tipo no VRMaster mudou. Confira o cadastro antes de prosseguir.');
  if (phase !== 'replay') {
    const items = await client.query('SELECT 1 FROM centrocustoitem WHERE id_centrocusto = $1 LIMIT 1', [vrId]);
    if (items.rowCount) throw new ConflictException('O tipo já tem itens no VRMaster. Confira os dois bancos.');
  }
}

// Re-read under the type lock: another request may have completed since allocation.
export async function checkManualCreation(
  session: PoolClient, prisma: PrismaService, request: ManualTypeRequest, vrId: number, header: ManualTypeHeader,
) {
  const receipt = await findManualReceipt(session, request);
  if (!receipt || receipt.vr_type_id !== vrId) {
    throw new ConflictException('Recibo de criação divergente. Confira os dois bancos.');
  }
  await checkManualHeader(session, vrId, header, receipt.pdt_type_id == null ? 'start' : 'replay');
  const current = await prisma.costCenterType.findUnique({
    where: { id_costcentertype_vr: vrId },
    include: { costCenterTypeItems: { orderBy: { id: 'asc' } } },
  });
  if (receipt.pdt_type_id == null) {
    if (current || receipt.pdt_started_at != null) {
      throw new ConflictException('Criação pendente de confirmação. Confira o cadastro no PDT e no VRMaster.');
    }
    return null;
  }
  if (!current || current.id !== receipt.pdt_type_id || fingerprint(current) !== request.fingerprint) {
    throw new ConflictException('O cadastro foi alterado ou removido. Atualize a listagem antes de prosseguir.');
  }
  const { costCenterTypeItems: _items, ...record } = current;
  return record;
}

// Commit only after validating the mappings and before calling Prisma. The local link may disappear later.
export async function startManualReceipt(session: PoolClient, request: ManualTypeRequest, vrId: number) {
  const { rowCount } = await session.query(`
    UPDATE pdtconnect.manual_cost_center_type_receipts SET pdt_started_at = now()
    WHERE request_id = $1 AND user_id = $2 AND request_sha256 = $3 AND vr_type_id = $4
      AND pdt_started_at IS NULL AND pdt_type_id IS NULL
  `, [request.key, request.userId, request.fingerprint, vrId]);
  if (rowCount !== 1) throw new ConflictException('A tentativa de criação mudou. Confira os dois bancos.');
}

// Complete in the same transaction as the ERP inserts.
export async function completeManualReceipt(
  client: PoolClient, request: ManualTypeRequest, vrId: number, pdtId: number,
) {
  const { rowCount } = await client.query(`
    UPDATE pdtconnect.manual_cost_center_type_receipts SET pdt_type_id = $1
    WHERE request_id = $2 AND user_id = $3 AND request_sha256 = $4 AND vr_type_id = $5
      AND pdt_started_at IS NOT NULL AND pdt_type_id IS NULL
  `, [pdtId, request.key, request.userId, request.fingerprint, vrId]);
  if (rowCount !== 1) throw new ConflictException('Não foi possível confirmar o recibo de criação. Confira os dois bancos.');
}
