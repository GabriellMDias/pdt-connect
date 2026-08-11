import { BadRequestException, Injectable } from "@nestjs/common";
import type { PoolClient } from "pg";
import { PgService } from "src/db/pg/pg.service";
import { TransactionLogService } from "src/stock-movement/transaction-log.service";

export type NotaFiscalEntradaCollectedValidity = {
  expirationDate: string;
  quantity: number;
};

export type NotaFiscalEntradaCollectedItem = {
  productId: number;
  barcode?: string | null;
  quantity: number;
  total: number;
  packageQuantity: number;
  boxWeight: number;
  temperature: number | null;
  validities: NotaFiscalEntradaCollectedValidity[];
};

export type RegisterNotaFiscalEntradaInput = {
  storeId: number;
  codigoUsuarioVrMaster: number;
  password: number;
  palletQuantity: number | null;
  appVersion: string;
  items: NotaFiscalEntradaCollectedItem[];
};

export type RegisterNotaFiscalEntradaResult = {
  password: number;
  collectedItemCount: number;
  groupedProductCount: number;
  validityCount: number;
  products: Array<{
    productId: number;
    collectorId: number;
  }>;
};

type QueryExecutor = Pick<PoolClient, "query">;

type GroupedProduct = {
  productId: number;
  barcode: string | null;
  total: number;
  packageQuantity: number;
  boxWeight: number;
  validities: NotaFiscalEntradaCollectedValidity[];
};

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

@Injectable()
export class NotaFiscalEntradaService {
  constructor(
    private readonly pg: PgService,
    private readonly transactionLogService: TransactionLogService,
  ) {}

  async registerConference(
    input: RegisterNotaFiscalEntradaInput,
    client?: QueryExecutor,
  ): Promise<RegisterNotaFiscalEntradaResult> {
    if (!client) {
      return this.pg.transaction((transaction) =>
        this.registerConferenceWithClient(input, transaction),
      );
    }

    return this.registerConferenceWithClient(input, client);
  }

  private async registerConferenceWithClient(
    input: RegisterNotaFiscalEntradaInput,
    client: QueryExecutor,
  ): Promise<RegisterNotaFiscalEntradaResult> {
    this.validateInput(input);

    const appVersion = input.appVersion.trim();
    const groupedProducts = this.groupProducts(input.items);
    let validityCount = 0;
    const products: RegisterNotaFiscalEntradaResult["products"] = [];

    for (const product of groupedProducts) {
      await client.query(
        `
          SELECT pg_advisory_xact_lock(
            hashtext($1 || ':' || CURRENT_DATE::text)
          )
        `,
        [
          `mobile-sync:incoming-invoice:${input.storeId}:${product.productId}:${input.password}`,
        ],
      );

      const existing = await client.query<{ id: number }>(
        `
          SELECT id
          FROM public.notaentradacoletor
          WHERE id_loja = $1
            AND id_produto = $2
            AND id_fornecedor IS NULL
            AND senha = $3
            AND data = CURRENT_DATE
          ORDER BY id ASC
          LIMIT 1
          FOR UPDATE
        `,
        [input.storeId, product.productId, input.password],
      );

      const existingId = Number(existing.rows[0]?.id);
      const persisted =
        Number.isInteger(existingId) && existingId > 0
          ? await client.query<{ id: number }>(
              `
              UPDATE public.notaentradacoletor
              SET quantidade = quantidade + $1,
                  qtdembalagem = $2,
                  pesocaixa = $3,
                  codigobarras = $4,
                  pesobalanca = 0,
                  lancamentomanual = FALSE,
                  qtddescargapalete = $5
              WHERE id = $6
              RETURNING id
            `,
              [
                product.total,
                product.packageQuantity,
                product.boxWeight,
                product.barcode,
                input.palletQuantity,
                existingId,
              ],
            )
          : await client.query<{ id: number }>(
              `
              INSERT INTO public.notaentradacoletor (
                id_loja,
                id_produto,
                id_fornecedor,
                senha,
                quantidade,
                qtdembalagem,
                codigobarras,
                data,
                pesocaixa,
                pesobalanca,
                lancamentomanual,
                qtddescargapalete,
                created_at
              )
              VALUES (
                $1, $2, NULL, $3, $4, $5, $6, CURRENT_DATE,
                $7, 0, FALSE, $8, CURRENT_TIMESTAMP
              )
              RETURNING id
            `,
              [
                input.storeId,
                product.productId,
                input.password,
                product.total,
                product.packageQuantity,
                product.barcode,
                product.boxWeight,
                input.palletQuantity,
              ],
            );

      const collectorId = Number(persisted.rows[0]?.id);
      if (!Number.isInteger(collectorId) || collectorId <= 0) {
        throw new Error(
          "O VRMaster não retornou o identificador da coleta de NF Entrada.",
        );
      }
      products.push({ productId: product.productId, collectorId });

      for (const validity of product.validities) {
        await client.query(
          `
            INSERT INTO public.notaentradacoletorvalidade (
              id_notaentradacoletor,
              datavalidade,
              quantidade,
              datacriacaovrmobile
            )
            VALUES (
              $1,
              $2::date,
              $3,
              TO_CHAR(CURRENT_TIMESTAMP, 'YYYY-MM-DD HH24:MI')
            )
          `,
          [collectorId, validity.expirationDate, validity.quantity],
        );
        validityCount += 1;
      }

      await this.transactionLogService.register(
        {
          storeId: input.storeId,
          productId: product.productId,
          formId: 698,
          transactionTypeId: 0,
          observation: "VR MOBILE(COLETOR)",
          codigoUsuarioVrMaster: input.codigoUsuarioVrMaster,
          referenceId: product.productId,
          alteracao: null,
          version: `VERSAO APP: ${appVersion}`,
        },
        client,
      );
    }

    return {
      password: input.password,
      collectedItemCount: input.items.length,
      groupedProductCount: groupedProducts.length,
      validityCount,
      products,
    };
  }

  private groupProducts(
    items: NotaFiscalEntradaCollectedItem[],
  ): GroupedProduct[] {
    const grouped = new Map<number, GroupedProduct>();

    for (const item of items) {
      const current = grouped.get(item.productId);
      if (current) {
        current.total += item.quantity;
        current.barcode = item.barcode ?? null;
        current.packageQuantity = item.packageQuantity;
        current.boxWeight = item.boxWeight;
        current.validities.push(...item.validities);
        continue;
      }

      grouped.set(item.productId, {
        productId: item.productId,
        barcode: item.barcode ?? null,
        total: item.quantity,
        packageQuantity: item.packageQuantity,
        boxWeight: item.boxWeight,
        validities: [...item.validities],
      });
    }

    return [...grouped.values()].sort(
      (left, right) => left.productId - right.productId,
    );
  }

  private validateInput(input: RegisterNotaFiscalEntradaInput): void {
    if (!Number.isInteger(input.storeId) || input.storeId <= 0) {
      throw new BadRequestException("Loja inválida para a NF de entrada.");
    }
    if (
      !Number.isInteger(input.codigoUsuarioVrMaster) ||
      input.codigoUsuarioVrMaster <= 0
    ) {
      throw new BadRequestException(
        "Usuário VRMaster inválido para a NF de entrada.",
      );
    }
    if (!Number.isSafeInteger(input.password) || input.password < 0) {
      throw new BadRequestException("Senha inválida para a NF de entrada.");
    }
    if (
      input.palletQuantity !== null &&
      (!Number.isSafeInteger(input.palletQuantity) || input.palletQuantity < 0)
    ) {
      throw new BadRequestException(
        "Quantidade de paletes inválida para a NF de entrada.",
      );
    }

    const appVersion = input.appVersion.trim();
    if (!appVersion || appVersion.length > 40) {
      throw new BadRequestException("Versão do aplicativo inválida.");
    }
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new BadRequestException(
        "A NF de entrada deve possuir ao menos um item.",
      );
    }

    for (const item of input.items) {
      if (!Number.isInteger(item.productId) || item.productId <= 0) {
        throw new BadRequestException("Produto inválido na NF de entrada.");
      }
      if (
        item.barcode != null &&
        !/^\d{1,14}$/.test(item.barcode)
      ) {
        throw new BadRequestException(
          "Código de barras inválido na NF de entrada.",
        );
      }
      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        throw new BadRequestException("Quantidade inválida na NF de entrada.");
      }
      if (!Number.isFinite(item.total) || item.total < 0) {
        throw new BadRequestException("Total inválido na NF de entrada.");
      }
      if (
        !Number.isSafeInteger(item.packageQuantity) ||
        item.packageQuantity <= 0
      ) {
        throw new BadRequestException(
          "Quantidade de embalagem inválida na NF de entrada.",
        );
      }
      if (!Number.isFinite(item.boxWeight) || item.boxWeight < 0) {
        throw new BadRequestException(
          "Peso da caixa inválido na NF de entrada.",
        );
      }
      if (item.temperature !== null && !Number.isFinite(item.temperature)) {
        throw new BadRequestException("Temperatura inválida na NF de entrada.");
      }
      if (!Array.isArray(item.validities)) {
        throw new BadRequestException("Validades inválidas na NF de entrada.");
      }
      for (const validity of item.validities) {
        if (!isValidIsoDate(validity.expirationDate)) {
          throw new BadRequestException(
            "Data de validade inválida na NF de entrada.",
          );
        }
        if (!Number.isFinite(validity.quantity) || validity.quantity <= 0) {
          throw new BadRequestException(
            "Quantidade da validade inválida na NF de entrada.",
          );
        }
      }
    }
  }
}
