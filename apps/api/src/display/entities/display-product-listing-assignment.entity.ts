import { ApiProperty, PickType } from "@nestjs/swagger";
import { DisplayProductListingStatus } from "@prisma/client";
import { StoreEntity } from "src/config/stores/entities/store.entity";

export class DisplayProductListingStoreEntity extends PickType(StoreEntity, [
  "id",
  "description",
  "storeName",
  "activeStatus",
] as const) {}

class DisplayAvailableProductListingEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: "integer" })
  storeId!: number;

  @ApiProperty()
  description!: string;

  @ApiProperty({ enum: DisplayProductListingStatus })
  status!: DisplayProductListingStatus;

  @ApiProperty({ type: "integer", minimum: 0 })
  productCount!: number;

  @ApiProperty({ type: DisplayProductListingStoreEntity })
  store!: DisplayProductListingStoreEntity;
}

class DisplayAssignedProductListingEntity extends DisplayAvailableProductListingEntity {
  @ApiProperty({ type: "integer", minimum: 0 })
  highlightCount!: number;
}

class DisplayProductListingAssignmentEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: "integer" })
  position!: number;

  @ApiProperty()
  active!: boolean;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;

  @ApiProperty({ type: DisplayAssignedProductListingEntity })
  listing!: DisplayAssignedProductListingEntity;
}

class DisplayProductListingsBaseEntity {
  @ApiProperty({ format: "uuid" })
  displayId!: string;

  @ApiProperty({ type: "integer", nullable: true })
  displayStoreId!: number | null;
}

export class DisplayProductListingsEntity extends DisplayProductListingsBaseEntity {
  @ApiProperty({ type: [DisplayProductListingAssignmentEntity] })
  items!: DisplayProductListingAssignmentEntity[];
}

export class DisplayAvailableProductListingsEntity extends DisplayProductListingsBaseEntity {
  @ApiProperty({ type: [DisplayAvailableProductListingEntity] })
  items!: DisplayAvailableProductListingEntity[];

  @ApiProperty({ type: "integer", minimum: 0 })
  total!: number;

  @ApiProperty({ type: "integer", minimum: 1 })
  page!: number;

  @ApiProperty({ type: "integer", minimum: 1, maximum: 50 })
  pageSize!: number;
}
