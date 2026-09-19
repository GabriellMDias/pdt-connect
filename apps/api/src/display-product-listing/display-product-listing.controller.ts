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
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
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

@ApiTags("display-product-listings")
@ApiBearerAuth()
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
  searchProducts(@Query() query: SearchDisplayProductsQueryDto) {
    return this.service.searchProducts(query);
  }

  @Get("merchandising")
  @PermissionsAny("display-product-listings:consultar", "displays:consultar")
  listMerchandising(@Query() query: ListMerchandisingQueryDto) {
    return this.service.listMerchandising(query);
  }

  @Get()
  @PermissionsAny("display-product-listings:consultar", "displays:consultar")
  list(@Query() query: ListProductListingsQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  create(@Body() dto: CreateProductListingDto) {
    return this.service.create(dto);
  }

  @Get(":id")
  @PermissionsAny("display-product-listings:consultar", "displays:consultar")
  get(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Query() query: GetProductListingQueryDto,
  ) {
    return this.service.get(listingId, query.includeProducts);
  }

  @Get(":id/products/:productId/image")
  @PermissionsAny("display-product-listings:consultar", "displays:consultar")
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
  update(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() dto: UpdateProductListingDto,
  ) {
    return this.service.update(listingId, dto);
  }

  @Delete(":id")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  remove(@Param("id", new ParseUUIDPipe()) listingId: string) {
    return this.service.remove(listingId);
  }

  @Post(":id/products")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  addProducts(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() dto: ProductListingItemsBatchDto,
  ) {
    return this.service.addProducts(listingId, dto);
  }

  @Delete(":id/products")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  removeProducts(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() dto: ProductListingItemsBatchDto,
  ) {
    return this.service.removeProducts(listingId, dto);
  }

  @Post(":id/products/select-filtered")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  selectFiltered(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() filters: ProductFilterDto,
  ) {
    return this.service.selectFiltered(listingId, filters);
  }

  @Patch(":id/products/:productId")
  @PermissionsAny("display-product-listings:gerenciar", "displays:editar")
  updateHighlight(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Param("productId", ParseIntPipe) productId: number,
    @Body() dto: UpdateProductListingHighlightDto,
  ) {
    return this.service.updateHighlight(listingId, productId, dto);
  }
}
