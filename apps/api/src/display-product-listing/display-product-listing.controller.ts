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
import { Permissions } from "src/auth/decorators/permissions.decorator";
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
  @Permissions("display-product-listings:consultar")
  searchProducts(@Query() query: SearchDisplayProductsQueryDto) {
    return this.service.searchProducts(query);
  }

  @Get("merchandising")
  @Permissions("display-product-listings:consultar")
  listMerchandising(@Query() query: ListMerchandisingQueryDto) {
    return this.service.listMerchandising(query);
  }

  @Get()
  @Permissions("display-product-listings:consultar")
  list(@Query() query: ListProductListingsQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @Permissions("display-product-listings:gerenciar")
  create(@Body() dto: CreateProductListingDto) {
    return this.service.create(dto);
  }

  @Get(":id")
  @Permissions("display-product-listings:consultar")
  get(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Query() query: GetProductListingQueryDto,
  ) {
    return this.service.get(listingId, query.includeProducts);
  }

  @Get(":id/products/:productId/image")
  @Permissions("display-product-listings:consultar")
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
  @Permissions("display-product-listings:gerenciar")
  update(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() dto: UpdateProductListingDto,
  ) {
    return this.service.update(listingId, dto);
  }

  @Delete(":id")
  @Permissions("display-product-listings:gerenciar")
  remove(@Param("id", new ParseUUIDPipe()) listingId: string) {
    return this.service.remove(listingId);
  }

  @Post(":id/products")
  @Permissions("display-product-listings:gerenciar")
  addProducts(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() dto: ProductListingItemsBatchDto,
  ) {
    return this.service.addProducts(listingId, dto);
  }

  @Delete(":id/products")
  @Permissions("display-product-listings:gerenciar")
  removeProducts(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() dto: ProductListingItemsBatchDto,
  ) {
    return this.service.removeProducts(listingId, dto);
  }

  @Post(":id/products/select-filtered")
  @Permissions("display-product-listings:gerenciar")
  selectFiltered(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body() filters: ProductFilterDto,
  ) {
    return this.service.selectFiltered(listingId, filters);
  }

  @Patch(":id/products/:productId")
  @Permissions("display-product-listings:gerenciar")
  updateHighlight(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Param("productId", ParseIntPipe) productId: number,
    @Body() dto: UpdateProductListingHighlightDto,
  ) {
    return this.service.updateHighlight(listingId, productId, dto);
  }
}
