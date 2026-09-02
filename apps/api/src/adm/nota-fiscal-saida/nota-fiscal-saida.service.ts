import { BadRequestException, Injectable } from "@nestjs/common";
import type { PoolClient } from "pg";
import { PgService } from "src/db/pg/pg.service";
import { TransactionLogService } from "src/stock-movement/transaction-log.service";

export type NotaFiscalSaidaCollectedItem = {
  productId: number;
  packagingType?: string | null;
  quantity: number;
  total: number;
  packageQuantity: number;
};

export type RegisterNotaFiscalSaidaInput = {
  storeId: number;
  codigoUsuarioVrMaster: number;
  password: number;
  appVersion: string;
  aggregationMode?: "legacy_quantity" | "total_by_last_package";
  items: NotaFiscalSaidaCollectedItem[];
};

export type RegisterNotaFiscalSaidaResult = {
  password: number;
  collectedItemCount: number;
  groupedProductCount: number;
};

type QueryExecutor = Pick<PoolClient, "query">;

type GroupedProduct = {
  productId: number;
  collectedValues: string[];
  packageQuantity: number;
  unitPackaging: boolean;
};

function isUnitPackaging(value: string | null | undefined): boolean {
  const normalized = value
    ?.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, "");

  return (
    normalized != null && ["UN", "UND", "UNID", "UNIDADE"].includes(normalized)
  );
}

@Injectable()
export class NotaFiscalSaidaService {
  constructor(
    private readonly pg: PgService,
    private readonly transactionLogService: TransactionLogService,
  ) {}

  async registerConference(
    input: RegisterNotaFiscalSaidaInput,
    client?: QueryExecutor,
  ): Promise<RegisterNotaFiscalSaidaResult> {
    if (!client) {
      return this.pg.transaction((transaction) =>
        this.registerConferenceWithClient(input, transaction),
      );
    }

    return this.registerConferenceWithClient(input, client);
  }

  private async registerConferenceWithClient(
    input: RegisterNotaFiscalSaidaInput,
    client: QueryExecutor,
  ): Promise<RegisterNotaFiscalSaidaResult> {
    const appVersion = input.appVersion.trim();

    if (!Number.isInteger(input.storeId) || input.storeId <= 0) {
      throw new BadRequestException("Loja inválida para a NF de saída.");
    }

    if (
      !Number.isInteger(input.codigoUsuarioVrMaster) ||
      input.codigoUsuarioVrMaster <= 0
    ) {
      throw new BadRequestException(
        "Usuário VRMaster inválido para a NF de saída.",
      );
    }

    if (!Number.isSafeInteger(input.password) || input.password < 0) {
      throw new BadRequestException("Senha inválida para a NF de saída.");
    }

    if (!appVersion || appVersion.length > 40) {
      throw new BadRequestException("Versão do aplicativo inválida.");
    }

    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new BadRequestException(
        "A NF de saída deve possuir ao menos um item.",
      );
    }

    const groupedProducts = this.groupProducts(
      input.items,
      input.aggregationMode ?? "total_by_last_package",
    );

    for (const product of groupedProducts) {
      await client.query(
        `
          WITH collected AS (
            SELECT COALESCE(SUM(value), 0::numeric) AS total
            FROM UNNEST($4::numeric[]) AS received(value)
          )
          INSERT INTO notasaidacoletor (
            id_loja,
            id_produto,
            senha,
            data,
            quantidade,
            qtdembalagem
          )
          SELECT
            $1,
            $2,
            $3,
            CURRENT_DATE,
            CASE
              WHEN $6::boolean THEN CASE
                WHEN $7::boolean
                  AND MOD(collected.total, $5::numeric) <> 0::numeric
                THEN collected.total
                ELSE ROUND(collected.total / $5::numeric, 3)
              END
              ELSE collected.total
            END,
            CASE
              WHEN $6::boolean
                AND $7::boolean
                AND MOD(collected.total, $5::numeric) <> 0::numeric
              THEN 1
              ELSE $5
            END
          FROM collected
          ON CONFLICT (id_loja, id_produto, senha, data)
          DO UPDATE SET
            quantidade = CASE
              WHEN $6::boolean THEN CASE
                WHEN $7::boolean AND MOD(
                  notasaidacoletor.quantidade::numeric
                  * notasaidacoletor.qtdembalagem::numeric
                  + (SELECT total FROM collected),
                  $5::numeric
                ) <> 0::numeric THEN
                  notasaidacoletor.quantidade::numeric
                  * notasaidacoletor.qtdembalagem::numeric
                  + (SELECT total FROM collected)
                ELSE ROUND(
                  (
                    notasaidacoletor.quantidade::numeric
                    * notasaidacoletor.qtdembalagem::numeric
                    + (SELECT total FROM collected)
                  ) / $5::numeric,
                  3
                )
              END
              ELSE notasaidacoletor.quantidade + (SELECT total FROM collected)
            END,
            qtdembalagem = CASE
              WHEN $6::boolean
                AND $7::boolean
                AND MOD(
                  notasaidacoletor.quantidade::numeric
                  * notasaidacoletor.qtdembalagem::numeric
                  + (SELECT total FROM collected),
                  $5::numeric
                ) <> 0::numeric
              THEN 1
              ELSE $5
            END
        `,
        [
          input.storeId,
          product.productId,
          input.password,
          product.collectedValues,
          product.packageQuantity,
          input.aggregationMode !== "legacy_quantity",
          product.unitPackaging,
        ],
      );

      await this.transactionLogService.register(
        {
          storeId: input.storeId,
          productId: product.productId,
          formId: 699,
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
    };
  }

  private groupProducts(
    items: NotaFiscalSaidaCollectedItem[],
    aggregationMode: NonNullable<
      RegisterNotaFiscalSaidaInput["aggregationMode"]
    >,
  ): GroupedProduct[] {
    const products = new Map<number, GroupedProduct>();
    const usesCollectedTotal = aggregationMode === "total_by_last_package";

    for (const item of items) {
      if (!Number.isInteger(item.productId) || item.productId <= 0) {
        throw new BadRequestException("Produto inválido na NF de saída.");
      }

      if (
        item.packagingType != null &&
        (typeof item.packagingType !== "string" ||
          !item.packagingType.trim() ||
          item.packagingType.length > 40)
      ) {
        throw new BadRequestException(
          "Tipo de embalagem inválido na NF de saída.",
        );
      }

      if (!Number.isFinite(item.total) || item.total < 0) {
        throw new BadRequestException("Total inválido na NF de saída.");
      }

      if (!Number.isFinite(item.quantity) || item.quantity < 0) {
        throw new BadRequestException("Quantidade inválida na NF de saída.");
      }

      if (!Number.isFinite(item.packageQuantity) || item.packageQuantity <= 0) {
        throw new BadRequestException(
          "Quantidade de embalagem inválida na NF de saída.",
        );
      }

      const current = products.get(item.productId);
      const collectedValue = usesCollectedTotal ? item.total : item.quantity;
      if (current) {
        current.collectedValues.push(String(collectedValue));
        current.packageQuantity = item.packageQuantity;
        current.unitPackaging = isUnitPackaging(item.packagingType);
        continue;
      }

      products.set(item.productId, {
        productId: item.productId,
        collectedValues: [String(collectedValue)],
        packageQuantity: item.packageQuantity,
        unitPackaging: isUnitPackaging(item.packagingType),
      });
    }

    return Array.from(products.values()).sort(
      (left, right) => left.productId - right.productId,
    );
  }
}
