import { ApiProperty } from "@nestjs/swagger";
import { DisplayMediaType, DisplayPlaylistScheduleType } from "@prisma/client";

export class DisplayContentScheduleEntity {
  @ApiProperty({ enum: DisplayPlaylistScheduleType })
  type!: DisplayPlaylistScheduleType;

  @ApiProperty({ type: String, nullable: true })
  specificStartLocal!: string | null;

  @ApiProperty({ type: String, nullable: true })
  specificEndLocal!: string | null;

  @ApiProperty({
    type: "array",
    items: { type: "integer", minimum: 1, maximum: 7 },
  })
  weekdays!: number[];

  @ApiProperty({ type: String, nullable: true })
  dailyStartTime!: string | null;

  @ApiProperty({ type: String, nullable: true })
  dailyEndTime!: string | null;

  @ApiProperty({ type: String, nullable: true })
  validFromLocalDate!: string | null;

  @ApiProperty({ type: String, nullable: true })
  validUntilLocalDate!: string | null;
}

export class DisplayContentMediaEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  originalName!: string;

  @ApiProperty({ enum: DisplayMediaType })
  type!: DisplayMediaType;

  @ApiProperty()
  mimeType!: string;

  @ApiProperty({ type: "integer", minimum: 1 })
  sizeBytes!: number;

  @ApiProperty({ pattern: "^[a-f0-9]{64}$" })
  sha256!: string;

  @ApiProperty({ type: "integer", nullable: true })
  widthPixels!: number | null;

  @ApiProperty({ type: "integer", nullable: true })
  heightPixels!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  durationSeconds!: number | null;

  @ApiProperty({
    description: "Caminho relativo à base /api; exige a credencial da TV.",
  })
  downloadUrl!: string;
}

export class DisplayContentItemEntity {
  @ApiProperty({ format: "uuid" })
  itemId!: string;

  @ApiProperty({ type: "integer", minimum: 0 })
  order!: number;

  @ApiProperty({ type: DisplayContentMediaEntity })
  media!: DisplayContentMediaEntity;
}

export class DisplayContentPlaylistEntity {
  @ApiProperty({ format: "uuid" })
  assignmentId!: string;

  @ApiProperty({ format: "uuid" })
  playlistId!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: "integer", minimum: 0 })
  order!: number;

  @ApiProperty()
  active!: boolean;

  @ApiProperty({ type: "integer", minimum: 1 })
  defaultDisplaySeconds!: number;

  @ApiProperty({ type: DisplayContentScheduleEntity })
  schedule!: DisplayContentScheduleEntity;

  @ApiProperty({ type: DisplayContentItemEntity, isArray: true })
  items!: DisplayContentItemEntity[];
}

export class DisplayContentProductEntity {
  @ApiProperty({ type: "integer" })
  idProduto!: number;

  @ApiProperty({ type: String, nullable: true })
  descricaoLojaVirtual!: string | null;

  @ApiProperty()
  descricaoCompleta!: string;

  @ApiProperty()
  descricao!: string;

  @ApiProperty()
  codigoBarras!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "Preço decimal em texto, conforme a consulta do ERP.",
  })
  precoNormal!: string | null;

  @ApiProperty({ type: String, nullable: true })
  precoOferta!: string | null;

  @ApiProperty({ type: String, nullable: true })
  precoConnect!: string | null;

  @ApiProperty()
  emOferta!: boolean;

  @ApiProperty()
  destaque!: boolean;

  @ApiProperty()
  possuiImagem!: boolean;

  @ApiProperty({ type: String, nullable: true })
  imghash!: string | null;

  @ApiProperty({ type: String, nullable: true })
  imageDownloadUrl!: string | null;

  @ApiProperty({ type: "integer", nullable: true })
  imageSizeBytes!: number | null;

  @ApiProperty({ type: String, nullable: true })
  imageMimeType!: string | null;
}

export class DisplayContentStoreEntity {
  @ApiProperty({ type: "integer" })
  id!: number;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ type: String, nullable: true })
  storeName!: string | null;
}

export class DisplayContentProductListingEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ format: "uuid" })
  assignmentId!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ type: DisplayContentStoreEntity })
  store!: DisplayContentStoreEntity;

  @ApiProperty({ enum: ["ACTIVE"] })
  status!: "ACTIVE";

  @ApiProperty({ type: "integer", minimum: 0 })
  order!: number;

  @ApiProperty({ oneOf: [{ type: "boolean", enum: [true] }] })
  active!: true;

  @ApiProperty({ pattern: "^[a-f0-9]{64}$" })
  revision!: string;

  @ApiProperty({ format: "date-time" })
  generatedAt!: string;

  @ApiProperty({ type: DisplayContentProductEntity, isArray: true })
  products!: DisplayContentProductEntity[];
}

class DisplayContentHeadEntity {
  @ApiProperty({ format: "uuid" })
  displayId!: string;

  @ApiProperty({ type: "integer", minimum: 1 })
  revision!: number;

  @ApiProperty()
  timeZone!: string;

  @ApiProperty({ format: "date-time" })
  serverTime!: string;

  @ApiProperty({ type: String, nullable: true })
  productsRevision!: string | null;

  @ApiProperty()
  productsAvailable!: boolean;
}

export class DisplayCurrentContentEntity extends DisplayContentHeadEntity {
  @ApiProperty({ oneOf: [{ type: "boolean", enum: [true] }] })
  upToDate!: true;
}

export class DisplayContentManifestEntity extends DisplayContentHeadEntity {
  @ApiProperty({ oneOf: [{ type: "boolean", enum: [false] }] })
  upToDate!: false;

  @ApiProperty({ type: String, nullable: true, format: "date-time" })
  productsGeneratedAt!: string | null;

  @ApiProperty({
    type: DisplayContentProductListingEntity,
    isArray: true,
    nullable: true,
  })
  productListings!: DisplayContentProductListingEntity[] | null;

  @ApiProperty({ type: DisplayContentPlaylistEntity, isArray: true })
  playlists!: DisplayContentPlaylistEntity[];
}
