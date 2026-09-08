import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DisplayProductListingStatus, Prisma } from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { PgService } from "src/db/pg/pg.service";
import { CreateProductListingDto } from "./dto/create-product-listing.dto";
import { ListMerchandisingQueryDto } from "./dto/merchandising.query.dto";
import { ListProductListingsQueryDto } from "./dto/list-product-listings.query.dto";
import {
  ProductListingItemsBatchDto,
  UpdateProductListingHighlightDto,
} from "./dto/product-listing-items.dto";
import { ProductFilterDto } from "./dto/product-filter.dto";
import { SearchDisplayProductsQueryDto } from "./dto/search-products.query.dto";
import { UpdateProductListingDto } from "./dto/update-product-listing.dto";
import { DisplayProductImageService } from "./display-product-image.service";
import { DisplayProductSnapshotService } from "./display-product-snapshot.service";
import {
  buildFilteredProductIdsQuery,
  buildProductSearchQueries,
  type ProductFilterInput,
  type ProductSearchRow,
} from "./display-product-query";

const LISTING_SUMMARY_INCLUDE = {
  store: {
    select: {
      id: true,
      description: true,
      storeName: true,
      activeStatus: true,
    },
  },
  _count: { select: { products: true } },
} satisfies Prisma.DisplayProductListingInclude;

const CREATE_MANY_CHUNK_SIZE = 500;

@Injectable()
export class DisplayProductListingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pg: PgService,
    private readonly productImages: DisplayProductImageService,
    private readonly snapshots: DisplayProductSnapshotService,
  ) {}

  async list(query: ListProductListingsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.DisplayProductListingWhereInput = {
      ...(query.storeId !== undefined ? { storeId: query.storeId } : {}),
      ...(query.status !== undefined ? { status: query.status } : {}),
      ...(query.description
        ? {
            description: {
              contains: query.description,
              mode: "insensitive" as const,
            },
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.displayProductListing.findMany({
        where,
        include: LISTING_SUMMARY_INCLUDE,
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.displayProductListing.count({ where }),
    ]);
    return {
      items: items.map((listing) => this.toListingSummary(listing)),
      total,
      page,
      pageSize,
    };
  }

  async create(dto: CreateProductListingDto) {
    await this.assertStoreExists(dto.storeId);
    const listing = await this.prisma.displayProductListing.create({
      data: {
        storeId: dto.storeId,
        description: dto.description,
        status: dto.status ?? DisplayProductListingStatus.ACTIVE,
      },
      include: LISTING_SUMMARY_INCLUDE,
    });
    return this.toListingSummary(listing);
  }

  async get(listingId: string, includeProducts = true) {
    if (!includeProducts) {
      const summary = await this.prisma.displayProductListing.findUnique({
        where: { id: listingId },
        include: LISTING_SUMMARY_INCLUDE,
      });
      if (!summary) throw this.listingNotFound();
      return this.toListingSummary(summary);
    }

    const listing = await this.prisma.displayProductListing.findUnique({
      where: { id: listingId },
      include: {
        store: LISTING_SUMMARY_INCLUDE.store,
        products: { orderBy: { productId: "asc" } },
      },
    });
    if (!listing) throw this.listingNotFound();

    const productIds = listing.products.map((item) => item.productId);
    const productRows = await this.findProductsByIds(
      listing.storeId,
      productIds,
    );
    const productsById = new Map(
      productRows.map((row) => [row.idProduto, row]),
    );
    return {
      id: listing.id,
      storeId: listing.storeId,
      store: listing.store,
      description: listing.description,
      status: listing.status,
      createdAt: listing.createdAt,
      updatedAt: listing.updatedAt,
      productCount: listing.products.length,
      products: listing.products.map((item) => {
        const current = productsById.get(item.productId);
        return current
          ? this.toProduct(current, {
              selected: true,
              highlight: item.highlight,
            })
          : {
              idProduto: item.productId,
              selected: true,
              highlight: item.highlight,
              availableForStore: false,
            };
      }),
    };
  }

  async update(listingId: string, dto: UpdateProductListingDto) {
    if (
      dto.storeId === undefined &&
      dto.description === undefined &&
      dto.status === undefined
    ) {
      throw new BadRequestException({
        code: "display_product_listing_empty_update",
        message: "Informe ao menos um campo para atualizar a listagem.",
      });
    }

    const current = await this.prisma.displayProductListing.findUnique({
      where: { id: listingId },
      select: { storeId: true, _count: { select: { products: true } } },
    });
    if (!current) throw this.listingNotFound();

    const storeChanged =
      dto.storeId !== undefined && dto.storeId !== current.storeId;
    if (storeChanged) {
      await this.assertStoreExists(dto.storeId!);
      if (current._count.products > 0 && !dto.clearProductsOnStoreChange) {
        throw new ConflictException({
          code: "display_product_listing_store_change_requires_clear",
          message:
            "Confirme a limpeza dos produtos para trocar a loja desta listagem.",
          productCount: current._count.products,
        });
      }
    }

    const listing = await this.prisma.$transaction(async (tx) => {
      if (storeChanged && current._count.products > 0) {
        await tx.displayProductListingItem.deleteMany({ where: { listingId } });
      }
      return tx.displayProductListing.update({
        where: { id: listingId },
        data: {
          ...(dto.storeId !== undefined ? { storeId: dto.storeId } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        include: LISTING_SUMMARY_INCLUDE,
      });
    });
    this.snapshots.invalidate(listingId);
    return this.toListingSummary(listing);
  }

  async remove(listingId: string) {
    let removed: { count: number };
    try {
      removed = await this.prisma.displayProductListing.deleteMany({
        where: { id: listingId },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2003"
      ) {
        throw new ConflictException({
          code: "display_product_listing_in_use",
          message:
            "Remova os vínculos com Displays antes de excluir esta Listagem de Produtos.",
        });
      }
      throw error;
    }
    if (removed.count !== 1) throw this.listingNotFound();
    this.snapshots.invalidate(listingId);
    return { id: listingId, deleted: true as const };
  }

  async searchProducts(query: SearchDisplayProductsQueryDto) {
    await this.assertStoreExists(query.storeId);
    let selectedProductIds: number[] | undefined;
    if (query.listingId) {
      const listing = await this.prisma.displayProductListing.findUnique({
        where: { id: query.listingId },
        select: { storeId: true },
      });
      if (!listing) throw this.listingNotFound();
      if (listing.storeId !== query.storeId) {
        throw new BadRequestException({
          code: "display_product_listing_store_mismatch",
          message: "A loja pesquisada não corresponde à loja da listagem.",
        });
      }
      if (query.selectedOnly) {
        const selected = await this.prisma.displayProductListingItem.findMany({
          where: { listingId: query.listingId },
          select: { productId: true },
        });
        selectedProductIds = selected.map((item) => item.productId);
      }
    } else if (query.selectedOnly) {
      throw new BadRequestException({
        code: "display_product_listing_selected_filter_requires_listing",
        message:
          "Informe a listagem para consultar somente produtos selecionados.",
      });
    }

    if (selectedProductIds?.length === 0) {
      return {
        items: [],
        total: 0,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 50,
      };
    }

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;
    const built = buildProductSearchQueries(
      { ...query, productIds: selectedProductIds },
      page,
      pageSize,
    );
    const [countResult, dataResult] = await Promise.all([
      this.pg.query<{ total: number }>(built.countSql, built.filterParameters),
      this.pg.query<ProductSearchRow>(built.dataSql, built.dataParameters),
    ]);

    const selected = query.listingId
      ? await this.prisma.displayProductListingItem.findMany({
          where: {
            listingId: query.listingId,
            productId: { in: dataResult.rows.map((row) => row.idProduto) },
          },
          select: { productId: true, highlight: true },
        })
      : [];
    const selectedById = new Map(
      selected.map((item) => [item.productId, item.highlight]),
    );

    return {
      items: dataResult.rows.map((row) =>
        this.toProduct(row, {
          selected: selectedById.has(row.idProduto),
          highlight: selectedById.get(row.idProduto) ?? false,
        }),
      ),
      total: Number(countResult.rows[0]?.total ?? 0),
      page,
      pageSize,
    };
  }

  async addProducts(listingId: string, dto: ProductListingItemsBatchDto) {
    const listing = await this.getListingStore(listingId);
    const availableIds = await this.findAvailableProductIds(
      listing.storeId,
      dto.productIds,
    );
    const available = new Set(availableIds);
    const invalidProductIds = dto.productIds.filter((id) => !available.has(id));
    if (invalidProductIds.length > 0) {
      throw new BadRequestException({
        code: "display_product_listing_products_unavailable",
        message:
          "Há produtos inativos ou indisponíveis para a loja da listagem.",
        invalidProductIds,
      });
    }

    const created = await this.prisma.displayProductListingItem.createMany({
      data: dto.productIds.map((productId) => ({ listingId, productId })),
      skipDuplicates: true,
    });
    if (created.count > 0) this.snapshots.invalidate(listingId);
    return {
      requested: dto.productIds.length,
      added: created.count,
      alreadySelected: dto.productIds.length - created.count,
    };
  }

  async removeProducts(listingId: string, dto: ProductListingItemsBatchDto) {
    await this.getListingStore(listingId);
    const removed = await this.prisma.displayProductListingItem.deleteMany({
      where: { listingId, productId: { in: dto.productIds } },
    });
    if (removed.count > 0) this.snapshots.invalidate(listingId);
    return { requested: dto.productIds.length, removed: removed.count };
  }

  async updateHighlight(
    listingId: string,
    productId: number,
    dto: UpdateProductListingHighlightDto,
  ) {
    const selected = await this.prisma.displayProductListingItem.findUnique({
      where: { listingId_productId: { listingId, productId } },
      select: { productId: true },
    });
    if (!selected) {
      throw new NotFoundException({
        code: "display_product_listing_item_not_found",
        message: "Produto não encontrado nesta listagem.",
      });
    }
    if (dto.highlight) {
      try {
        await this.productImages.getProductImage(listingId, productId);
      } catch {
        throw new BadRequestException({
          code: "display_product_highlight_requires_image",
          message: "Produto sem imagem não pode ser marcado como Destaque.",
        });
      }
    }
    const updated = await this.prisma.displayProductListingItem.updateMany({
      where: { listingId, productId },
      data: { highlight: dto.highlight },
    });
    if (updated.count !== 1) {
      throw new NotFoundException({
        code: "display_product_listing_item_not_found",
        message: "Produto não encontrado nesta listagem.",
      });
    }
    this.snapshots.invalidate(listingId);
    return { listingId, productId, highlight: dto.highlight };
  }

  async selectFiltered(listingId: string, filters: ProductFilterDto) {
    const listing = await this.getListingStore(listingId);
    if (listing.storeId !== filters.storeId) {
      throw new BadRequestException({
        code: "display_product_listing_store_mismatch",
        message: "A loja dos filtros não corresponde à loja da listagem.",
      });
    }
    const ids = await this.findFilteredProductIds(filters);
    if (ids.length === 0) return { matched: 0, added: 0, alreadySelected: 0 };

    const chunks = this.chunk(ids, CREATE_MANY_CHUNK_SIZE);
    const added = await this.prisma.$transaction(async (tx) => {
      let count = 0;
      for (const productIds of chunks) {
        const created = await tx.displayProductListingItem.createMany({
          data: productIds.map((productId) => ({ listingId, productId })),
          skipDuplicates: true,
        });
        count += created.count;
      }
      return count;
    });
    if (added > 0) this.snapshots.invalidate(listingId);
    return { matched: ids.length, added, alreadySelected: ids.length - added };
  }

  async listMerchandising(query: ListMerchandisingQueryDto) {
    await this.assertStoreExists(query.storeId);
    const parents = [
      query.merchandising1,
      query.merchandising2,
      query.merchandising3,
      query.merchandising4,
    ];
    const requiredParentCount = query.level - 1;
    const missingParent = parents
      .slice(0, requiredParentCount)
      .some((value) => value === undefined);
    const extraParent = parents
      .slice(requiredParentCount)
      .some((value) => value !== undefined);
    if (missingParent || extraParent) {
      throw new BadRequestException({
        code: "display_product_listing_invalid_merchandising_path",
        message:
          "Informe exatamente o caminho pai completo do nível mercadológico solicitado.",
      });
    }

    const parameters: unknown[] = [query.level, query.storeId];
    const parentConditions: string[] = [];
    const productPathConditions: string[] = [];
    for (let index = 0; index < requiredParentCount; index += 1) {
      parameters.push(parents[index]);
      const reference = `$${parameters.length}::int`;
      parentConditions.push(`m.mercadologico${index + 1} = ${reference}`);
      productPathConditions.push(
        `p.mercadologico${index + 1} = m.mercadologico${index + 1}`,
      );
    }
    productPathConditions.push(
      `p.mercadologico${query.level} = m.mercadologico${query.level}`,
    );

    const result = await this.pg.query<{ code: number; description: string }>(
      `
        SELECT
          m.mercadologico${query.level}::int AS code,
          m.descricao AS description
        FROM mercadologico m
        WHERE m.nivel = $1::int
          ${parentConditions.length ? `AND ${parentConditions.join(" AND ")}` : ""}
          AND EXISTS (
            SELECT 1
            FROM produto p
            WHERE ${productPathConditions.join(" AND ")}
              AND EXISTS (
                SELECT 1 FROM produtocomplemento pc
                WHERE pc.id_produto = p.id
                  AND pc.id_loja = $2::int
                  AND pc.id_situacaocadastro = 1
              )
              AND EXISTS (
                SELECT 1 FROM produtoautomacao pa
                WHERE pa.id_produto = p.id AND pa.lojavirtual = true
              )
          )
        ORDER BY m.descricao, m.mercadologico${query.level}
      `,
      parameters,
    );
    return {
      level: query.level,
      parentPath: parents.slice(0, requiredParentCount),
      items: result.rows.map((row) => ({
        code: row.code,
        description: row.description,
        path: [...parents.slice(0, requiredParentCount), row.code].join("."),
      })),
    };
  }

  private async findProductsByIds(storeId: number, productIds: number[]) {
    if (productIds.length === 0) return [];
    const built = buildProductSearchQueries(
      { storeId, productIds },
      1,
      productIds.length,
    );
    const result = await this.pg.query<ProductSearchRow>(
      built.dataSql,
      built.dataParameters,
    );
    return result.rows;
  }

  private async findAvailableProductIds(storeId: number, productIds: number[]) {
    return this.findFilteredProductIds({ storeId, productIds });
  }

  private async findFilteredProductIds(filters: ProductFilterInput) {
    const built = buildFilteredProductIdsQuery(filters);
    const result = await this.pg.query<{ idProduto: number }>(
      built.sql,
      built.parameters,
    );
    return result.rows.map((row) => row.idProduto);
  }

  private async getListingStore(listingId: string) {
    const listing = await this.prisma.displayProductListing.findUnique({
      where: { id: listingId },
      select: { id: true, storeId: true },
    });
    if (!listing) throw this.listingNotFound();
    return listing;
  }

  private async assertStoreExists(storeId: number) {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true },
    });
    if (!store) {
      throw new NotFoundException({
        code: "display_product_listing_store_not_found",
        message: "Loja não encontrada no PDT Connect.",
      });
    }
  }

  private toListingSummary(listing: {
    id: string;
    storeId: number;
    description: string;
    status: DisplayProductListingStatus;
    createdAt: Date;
    updatedAt: Date;
    store: unknown;
    _count: { products: number };
  }) {
    return {
      id: listing.id,
      storeId: listing.storeId,
      store: listing.store,
      description: listing.description,
      status: listing.status,
      productCount: listing._count.products,
      createdAt: listing.createdAt,
      updatedAt: listing.updatedAt,
    };
  }

  private toProduct(
    row: ProductSearchRow,
    selection: { selected: boolean; highlight: boolean },
  ) {
    const merchandising = [1, 2, 3, 4, 5].map((level) => ({
      level,
      code: row[`mercadologico${level}` as keyof ProductSearchRow] as
        | number
        | null,
      description: row[
        `descricaoMercadologico${level}` as keyof ProductSearchRow
      ] as string | null,
    }));
    return {
      idProduto: row.idProduto,
      descricaoCompleta: row.descricaoCompleta,
      descricaoLojaVirtual: row.descricaoLojaVirtual,
      codigoBarras: row.codigoBarras,
      precoNormal: row.precoNormal,
      precoOferta: row.precoOferta,
      precoConnect: row.precoConnect,
      merchandising,
      merchandisingPath: merchandising.map((item) => item.code).join("."),
      selected: selection.selected,
      highlight: selection.highlight,
      availableForStore: true,
    };
  }

  private listingNotFound() {
    return new NotFoundException({
      code: "display_product_listing_not_found",
      message: "Listagem de produtos não encontrada.",
    });
  }

  private chunk<T>(items: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let index = 0; index < items.length; index += size) {
      chunks.push(items.slice(index, index + size));
    }
    return chunks;
  }
}
