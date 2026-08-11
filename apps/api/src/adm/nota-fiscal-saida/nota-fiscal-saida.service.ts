import { BadRequestException, Injectable } from "@nestjs/common";
import type { PoolClient } from "pg";
import { PgService } from "src/db/pg/pg.service";
import { TransactionLogService } from "src/stock-movement/transaction-log.service";

export type NotaFiscalSaidaCollectedItem = {
  productId: number;
  quantity: number;
  total: number;
  packageQuantity: number;
};

export type RegisterNotaFiscalSaidaInput = {
  storeId: number;
  codigoUsuarioVrMaster: number;
  password: number;
  appVersion: string;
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
  quantity: number;
  packageQuantity: number;
};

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

    const groupedProducts = this.groupProducts(input.items);

    for (const product of groupedProducts) {
      await client.query(
        `
          INSERT INTO notasaidacoletor (
            id_loja,
            id_produto,
            senha,
            data,
            quantidade,
            qtdembalagem
          )
          VALUES ($1, $2, $3, CURRENT_DATE, $4, $5)
          ON CONFLICT (id_loja, id_produto, senha, data)
          DO UPDATE SET
            quantidade = notasaidacoletor.quantidade + EXCLUDED.quantidade,
            qtdembalagem = EXCLUDED.qtdembalagem
        `,
        [
          input.storeId,
          product.productId,
          input.password,
          product.quantity,
          product.packageQuantity,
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
  ): GroupedProduct[] {
    const products = new Map<number, GroupedProduct>();

    for (const item of items) {
      if (!Number.isInteger(item.productId) || item.productId <= 0) {
        throw new BadRequestException("Produto inválido na NF de saída.");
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
      if (current) {
        current.quantity += item.quantity;
        current.packageQuantity = item.packageQuantity;
        continue;
      }

      products.set(item.productId, {
        productId: item.productId,
        quantity: item.quantity,
        packageQuantity: item.packageQuantity,
      });
    }

    return Array.from(products.values()).sort(
      (left, right) => left.productId - right.productId,
    );
  }
}
