import { ApiProperty, ApiPropertyOptional, getSchemaPath } from "@nestjs/swagger";
import { DisplayProductListingStatus } from "@prisma/client";
import { DisplayPairingErrorEntity } from "../display/entities/display-pairing.entity";
import { DisplayProductListingStoreEntity } from "../display/entities/display-product-listing-assignment.entity";

export class ProductListingCatalogErrorEntity extends DisplayPairingErrorEntity {
  @ApiPropertyOptional({ type: "integer" })
  productCount?: number;

  @ApiPropertyOptional({ type: "array", items: { type: "integer" } })
  invalidProductIds?: number[];
}

class ProductListingPageEntity {
  @ApiProperty({ type: "integer", minimum: 0 })
  total!: number;

  @ApiProperty({ type: "integer", minimum: 1 })
  page!: number;

  @ApiProperty({ type: "integer", minimum: 1, maximum: 100 })
  pageSize!: number;
}

export class ProductListingSummaryEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: "integer" })
  storeId!: number;

  @ApiProperty({ type: DisplayProductListingStoreEntity })
  store!: DisplayProductListingStoreEntity;

  @ApiProperty()
  description!: string;

  @ApiProperty({ enum: DisplayProductListingStatus })
  status!: DisplayProductListingStatus;

  @ApiProperty({ type: "integer", minimum: 0 })
  productCount!: number;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;
}

export class ProductListingsPageEntity extends ProductListingPageEntity {
  @ApiProperty({ type: [ProductListingSummaryEntity] })
  items!: ProductListingSummaryEntity[];
}

class ProductMerchandisingLevelEntity {
  @ApiProperty({ type: "integer", minimum: 1, maximum: 5 })
  level!: number;

  @ApiProperty({ type: "integer", nullable: true })
  code!: number | null;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;
}

export class ProductListingSelectionEntity {
  @ApiProperty({ type: "integer" })
  idProduto!: number;

  @ApiProperty()
  selected!: boolean;

  @ApiProperty()
  highlight!: boolean;

  @ApiProperty()
  availableForStore!: boolean;
}

export class ProductListingResolvedProductEntity extends ProductListingSelectionEntity {
  @ApiProperty({ type: String, nullable: true })
  descricaoCompleta!: string | null;

  @ApiProperty({ type: String, nullable: true })
  descricaoLojaVirtual!: string | null;

  @ApiProperty()
  codigoBarras!: string;

  @ApiProperty({ type: String, nullable: true })
  precoNormal!: string | null;

  @ApiProperty({ type: String, nullable: true })
  precoOferta!: string | null;

  @ApiProperty({ type: String, nullable: true })
  precoConnect!: string | null;

  @ApiProperty({ type: [ProductMerchandisingLevelEntity] })
  merchandising!: ProductMerchandisingLevelEntity[];

  @ApiProperty()
  merchandisingPath!: string;
}

export class ProductListingDetailEntity extends ProductListingSummaryEntity {
  @ApiProperty({
    type: "array",
    items: {
      oneOf: [
        {
          allOf: [
            { $ref: getSchemaPath(ProductListingResolvedProductEntity) },
            { type: "object", properties: { availableForStore: { type: "boolean", enum: [true] } } },
          ],
        },
        {
          allOf: [
            { $ref: getSchemaPath(ProductListingSelectionEntity) },
            { type: "object", properties: { availableForStore: { type: "boolean", enum: [false] } } },
          ],
        },
      ],
    },
  })
  products!: ProductListingSelectionEntity[];
}

export class ProductListingSearchPageEntity extends ProductListingPageEntity {
  @ApiProperty({ type: [ProductListingResolvedProductEntity] })
  items!: ProductListingResolvedProductEntity[];
}

class ProductListingMerchandisingOptionEntity {
  @ApiProperty({ type: "integer" })
  code!: number;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty()
  path!: string;
}

export class ProductListingMerchandisingEntity {
  @ApiProperty({ type: "integer", minimum: 1, maximum: 5 })
  level!: number;

  @ApiProperty({ type: "array", items: { type: "integer" } })
  parentPath!: number[];

  @ApiProperty({ type: [ProductListingMerchandisingOptionEntity] })
  items!: ProductListingMerchandisingOptionEntity[];
}

export class ProductListingDeletedEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: Boolean, example: true })
  deleted!: true;
}

class ProductListingAddedCountsEntity {
  @ApiProperty({ type: "integer", minimum: 0 })
  added!: number;

  @ApiProperty({ type: "integer", minimum: 0 })
  alreadySelected!: number;
}

export class ProductListingAddedEntity extends ProductListingAddedCountsEntity {
  @ApiProperty({ type: "integer" })
  requested!: number;
}

export class ProductListingFilteredEntity extends ProductListingAddedCountsEntity {
  @ApiProperty({ type: "integer", minimum: 0 })
  matched!: number;
}

export class ProductListingRemovedEntity {
  @ApiProperty({ type: "integer" })
  requested!: number;

  @ApiProperty({ type: "integer", minimum: 0 })
  removed!: number;
}

export class ProductListingHighlightEntity {
  @ApiProperty({ format: "uuid" })
  listingId!: string;

  @ApiProperty({ type: "integer" })
  productId!: number;

  @ApiProperty()
  highlight!: boolean;
}

export const productListingImageResponse = {
  content: Object.fromEntries(["image/jpeg", "image/png", "image/webp"].map(
    (mime) => [mime, { schema: { type: "string", format: "binary" } }],
  )),
  headers: {
    ETag: { schema: { type: "string" } },
    "Cache-Control": { schema: { type: "string" } },
    "Content-Length": { schema: { type: "integer" } },
  },
};
