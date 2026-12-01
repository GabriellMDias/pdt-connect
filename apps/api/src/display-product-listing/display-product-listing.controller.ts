import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiHeader,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import type { Request, Response } from "express";
import { PermissionsAny } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { CreateProductListingDto } from "./dto/create-product-listing.dto";
import { GetProductListingQueryDto } from "./dto/get-product-listing.query.dto";
import { ListMerchandisingQueryDto } from "./dto/merchandising.query.dto";
import { ListProductListingsQueryDto } from "./dto/list-product-listings.query.dto";
import {
  ProductListingItemsBatchDto,
  UpdateProductListingHighlightDto,
} from "./dto/product-listing-items.dto";
import { ProductFilterDto } from "./dto/product-filter.dto";
import { SearchDisplayProductsQueryDto } from "./dto/search-products.query.dto";
import { UpdateProductListingDto } from "./dto/update-product-listing.dto";
import { DisplayProductListingService } from "./display-product-listing.service";
import { DisplayProductImageService } from "./display-product-image.service";
import {
  ProductListingAddedEntity,
  ProductListingCatalogErrorEntity,
  ProductListingDeletedEntity,
  ProductListingDetailEntity,
  ProductListingFilteredEntity,
  ProductListingHighlightEntity,
  ProductListingMerchandisingEntity,
  ProductListingRemovedEntity,
  ProductListingResolvedProductEntity,
  ProductListingSearchPageEntity,
  ProductListingSelectionEntity,
  ProductListingSummaryEntity,
  ProductListingsPageEntity,
  productListingImageResponse,
} from "./display-product-listing-contract";

const listingIdParameter = { name: "id", schema: { type: "string", format: "uuid" } };
const productIdParameter = { name: "productId", schema: { type: "integer" } };

@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
export class DisplayProductListingController {
  constructor(
    private readonly service: DisplayProductListingService,
    private readonly productImages: DisplayProductImageService,
  ) {}

  @Get("products/search")
  @PermissionsAny("display-product-listings:consultar", "displays:consultar")
  @ApiOperation({
    summary: "Pesquisar produtos ativos na loja pelo VRMaster",
    description: "Aplica filtros da loja e marca seleção e destaque quando recebe uma listagem da mesma loja.",
  })
  @ApiOkResponse({ type: ProductListingSearchPageEntity })
  searchProducts(@Query() query: SearchDisplayProductsQueryDto) {
    return this.service.searchProducts(query);
  }

  @Get("merchandising")
  @PermissionsAny("display-product-listings:consultar", "displays:consultar")
  @ApiOperation({
    summary: "Consultar um nível da hierarquia mercadológica",
    description: "Exige o caminho pai completo do nível e retorna opções usadas por produtos ativos na loja.",
  })
  @ApiOkResponse({ type: ProductListingMerchandisingEntity })
  listMerchandising(@Query() query: ListMerchandisingQueryDto) {
    return this.service.listMerchandising(query);
  }

  @Get()
  @PermissionsAny("display-product-listings:consultar", "displays:consultar")
  @ApiOperation({ summary: "Paginar listagens de produtos do Display" })
  @ApiOkResponse({ type: ProductListingsPageEntity })
  list(@Query() query: ListProductListingsQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  @ApiOperation({ summary: "Criar uma listagem vazia para uma loja do PDT" })
  @ApiCreatedResponse({ type: ProductListingSummaryEntity })
  create(@Body() dto: CreateProductListingDto) {
    return this.service.create(dto);
  }

  @Get(":id")
  @PermissionsAny("display-product-listings:consultar", "displays:consultar")
  @ApiOperation({
    summary: "Consultar listagem com resumo ou produtos",
    description: "includeProducts=false retorna somente o resumo local. O detalhe preserva a seleção de produtos indisponíveis no ERP.",
  })
  @ApiParam(listingIdParameter)
  @ApiExtraModels(ProductListingSummaryEntity, ProductListingDetailEntity,
    ProductListingResolvedProductEntity, ProductListingSelectionEntity)
  @ApiOkResponse({
    schema: {
      oneOf: [
        { allOf: [{ $ref: getSchemaPath(ProductListingSummaryEntity) }, { not: { required: ["products"] } }] },
        { $ref: getSchemaPath(ProductListingDetailEntity) },
      ],
    },
  })
  get(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Query() query: GetProductListingQueryDto,
  ) {
    return this.service.get(listingId, query.includeProducts);
  }

  @Get(":id/products/:productId/image")
  @PermissionsAny("display-product-listings:consultar", "displays:consultar")
  @ApiOperation({
    summary: "Abrir prévia de imagem de produto na loja da listagem",
    description: "A consulta usa o cache da loja ou o provedor. Responde com cache privado e aceita revalidação por ETag.",
  })
  @ApiParam(listingIdParameter)
  @ApiParam(productIdParameter)
  @ApiHeader({ name: "If-None-Match", required: false })
  @ApiHeader({ name: "Range", required: false })
  @ApiOkResponse(productListingImageResponse)
  @ApiResponse({
    ...productListingImageResponse,
    status: 206,
    description: "Intervalo de bytes da imagem.",
    headers: { ...productListingImageResponse.headers, "Content-Range": { schema: { type: "string" } } },
  })
  @ApiResponse({ status: 304, description: "Imagem inalterada." })
  @ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
  @ApiResponse({ status: 502, type: ProductListingCatalogErrorEntity })
  @ApiResponse({ status: 503, type: ProductListingCatalogErrorEntity })
  @ApiResponse({ status: 504, type: ProductListingCatalogErrorEntity })
  async getProductImage(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Param("productId", ParseIntPipe) productId: number,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    const image = await this.productImages.getProductImage(
      listingId,
      productId,
    );
    if (request.headers["if-none-match"] === image.etag) {
      response.status(304).end();
      return;
    }
    await new Promise<void>((resolve, reject) => {
      response.sendFile(
        image.absolutePath,
        {
          headers: {
            "Content-Type": image.mimeType,
            "Content-Length": image.sizeBytes.toString(),
            "Cache-Control": `private, max-age=${image.clientCacheSeconds}`,
            ETag: image.etag,
          },
        },
        (error) => {
          if (error) reject(error);
          else resolve();
        },
      );
    });
  }

  @Patch(":id")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  @ApiOperation({
    summary: "Editar metadados ou trocar a loja da listagem",
    description: "A troca de loja com produtos selecionados exige confirmação de limpeza. A troca e a limpeza usam a mesma transação.",
  })
  @ApiParam(listingIdParameter)
  @ApiOkResponse({ type: ProductListingSummaryEntity })
  @ApiConflictResponse({ type: ProductListingCatalogErrorEntity })
  update(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() dto: UpdateProductListingDto,
  ) {
    return this.service.update(listingId, dto);
  }

  @Delete(":id")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  @ApiOperation({ summary: "Excluir listagem sem vínculos com Displays" })
  @ApiParam(listingIdParameter)
  @ApiOkResponse({ type: ProductListingDeletedEntity })
  @ApiConflictResponse({ type: ProductListingCatalogErrorEntity })
  remove(@Param("id", new ParseUUIDPipe()) listingId: string) {
    return this.service.remove(listingId);
  }

  @Post(":id/products")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  @ApiOperation({
    summary: "Adicionar produtos ativos da loja à listagem",
    description: "Produto indisponível rejeita o lote. Repetir o lote contabiliza os itens que já estavam selecionados.",
  })
  @ApiParam(listingIdParameter)
  @ApiCreatedResponse({ type: ProductListingAddedEntity })
  addProducts(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() dto: ProductListingItemsBatchDto,
  ) {
    return this.service.addProducts(listingId, dto);
  }

  @Delete(":id/products")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  @ApiOperation({ summary: "Retirar produtos selecionados da listagem", description: "A remoção usa os IDs da seleção e funciona mesmo quando o produto ficou indisponível no ERP." })
  @ApiParam(listingIdParameter)
  @ApiOkResponse({ type: ProductListingRemovedEntity })
  removeProducts(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() dto: ProductListingItemsBatchDto,
  ) {
    return this.service.removeProducts(listingId, dto);
  }

  @Post(":id/products/select-filtered")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  @ApiOperation({ summary: "Adicionar todos os produtos que correspondem ao filtro da loja" })
  @ApiParam(listingIdParameter)
  @ApiCreatedResponse({ type: ProductListingFilteredEntity })
  selectFiltered(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() filters: ProductFilterDto,
  ) {
    return this.service.selectFiltered(listingId, filters);
  }

  @Patch(":id/products/:productId")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  @ApiOperation({ summary: "Alterar destaque de um produto selecionado", description: "Ativar o destaque exige uma imagem disponível. Desativar altera apenas a seleção." })
  @ApiParam(listingIdParameter)
  @ApiParam(productIdParameter)
  @ApiOkResponse({ type: ProductListingHighlightEntity })
  updateHighlight(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Param("productId", ParseIntPipe) productId: number,
    @Body() dto: UpdateProductListingHighlightDto,
  ) {
    return this.service.updateHighlight(listingId, productId, dto);
  }
}
