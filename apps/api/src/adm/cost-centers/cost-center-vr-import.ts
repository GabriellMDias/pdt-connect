import { ConflictException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { PgService } from 'src/db/pg/pg.service';
import type { CostCenterSnk } from './entities/cost-center-snk.entity';
import { nextVrCostCenterTypeId } from './cost-center-vr-locks';

type CopyReceipt = { vr_type_id: number; copy_sha256: string };

export const levelThreeCenterJoin = `
  JOIN centrocusto cc ON cc.centrocusto1 = cci.centrocusto1
    AND cc.centrocusto2 = cci.centrocusto2
    AND cc.centrocusto3 = cci.centrocusto3
    AND cc.nivel = 3`;

// Keep nulls, repeated items and the original numeric precision. The template
// may have changed since the copy, so only inspect the recorded destination.
async function copyFingerprint(client: PoolClient, center: CostCenterSnk, vrId: number) {
  const { rows } = await client.query({
    rowMode: 'array',
    text: `
      SELECT cc.id, t.descricao, t.id_situacaocadastro, t.id_grupoeconomico, t.utilizapercentual,
             cci.centrocusto1, cci.centrocusto2, cci.centrocusto3, cci.id_loja, cci.percentual::text
      FROM tipocentrocusto t
      JOIN centrocustoitem cci ON cci.id_centrocusto = t.id
      LEFT ${levelThreeCenterJoin}
      WHERE t.id = $1
      ORDER BY cci.centrocusto1, cci.centrocusto2, cci.centrocusto3, cci.id_loja, cci.percentual::text, cc.id
    `,
    values: [vrId],
  });
  if (!rows.some(([mappedId]) => mappedId != null)) return null;
  return createHash('sha256')
    .update(JSON.stringify([center.CODCENCUS, center.DESCRCENCUS, vrId, rows]))
    .digest('hex');
}

export async function assertSankhyaCopy(session: PoolClient, center: CostCenterSnk, receipt: CopyReceipt) {
  const fingerprint = await copyFingerprint(session, center, receipt.vr_type_id);
  if (fingerprint !== receipt.copy_sha256) {
    throw new ConflictException('O centro Sankhya ou a cópia no VRMaster diverge do recibo. Confira os dois bancos.');
  }
}

// The caller owns the same import session until the PDT association commits.
export async function copyOrResumeSankhyaType(pg: PgService, session: PoolClient, center: CostCenterSnk) {
  const { rows: [receipt] } = await session.query<CopyReceipt>(`
    SELECT vr_type_id, copy_sha256 FROM pdtconnect.sankhya_cost_center_type_receipts
    WHERE codcencus = $1
  `, [center.CODCENCUS]);

  if (receipt) {
    await assertSankhyaCopy(session, center, receipt);
    return receipt;
  }

  return pg.transaction(async client => {
    const vrId = await nextVrCostCenterTypeId(client);
    if (vrId == null) throw new NotFoundException('Tipo de rateio de referência 21 não encontrado no VRMaster.');
    await client.query(`
      INSERT INTO tipocentrocusto (id, descricao, id_situacaocadastro, id_grupoeconomico, utilizapercentual)
      VALUES ($1, $2, 1, 1, true)
    `, [vrId, center.DESCRCENCUS]);
    await client.query(`
      INSERT INTO centrocustoitem (id_centrocusto, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual)
      SELECT $1, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual
      FROM centrocustoitem WHERE id_centrocusto = 21
    `, [vrId]);

    const fingerprint = await copyFingerprint(client, center, vrId);
    if (!fingerprint) {
      throw new NotFoundException('O tipo de rateio 21 do VRMaster não possui itens com centro de nível 3.');
    }
    const { rowCount } = await client.query(`
      INSERT INTO pdtconnect.sankhya_cost_center_type_receipts (codcencus, vr_type_id, copy_sha256)
      VALUES ($1, $2, $3) ON CONFLICT DO NOTHING
    `, [center.CODCENCUS, vrId, fingerprint]);
    if (rowCount !== 1) {
      throw new ConflictException('Já existe um recibo para o código Sankhya ou o ID do VRMaster.');
    }
    return { vr_type_id: vrId, copy_sha256: fingerprint };
  }, session);
}
