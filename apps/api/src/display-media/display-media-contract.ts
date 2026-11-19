import { ApiProperty } from "@nestjs/swagger";
import { DisplayMediaType } from "@prisma/client";

export class DisplayMediaEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  originalName!: string;

  @ApiProperty({ enum: DisplayMediaType })
  type!: DisplayMediaType;

  @ApiProperty()
  mimeType!: string;

  @ApiProperty({ pattern: "^[0-9]+$", description: "Tamanho em bytes como texto decimal." })
  sizeBytes!: string;

  @ApiProperty({ pattern: "^[a-f0-9]{64}$" })
  sha256!: string;

  @ApiProperty({ description: "Chave relativa do objeto no armazenamento." })
  storageKey!: string;

  @ApiProperty({ type: "integer", nullable: true })
  widthPixels!: number | null;

  @ApiProperty({ type: "integer", nullable: true })
  heightPixels!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  durationSeconds!: number | null;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;
}

class DisplayMediaPageEntity {
  @ApiProperty({ type: "integer", minimum: 0 })
  total!: number;

  @ApiProperty({ type: "integer", minimum: 1 })
  page!: number;

  @ApiProperty({ type: "integer", minimum: 1, maximum: 100 })
  pageSize!: number;
}

export class DisplayMediaListEntity extends DisplayMediaPageEntity {
  @ApiProperty({ type: [DisplayMediaEntity] })
  items!: DisplayMediaEntity[];
}

export class DeletedDisplayMediaPlaylistEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: Boolean, example: true })
  deleted!: true;
}

class DisplayMediaPlaylistBaseEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: "integer" })
  defaultDisplaySeconds!: number;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;
}

class DisplayMediaPlaylistSummaryEntity extends DisplayMediaPlaylistBaseEntity {
  @ApiProperty({ type: "integer" })
  itemCount!: number;
}

class DisplayMediaPlaylistItemEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: "integer" })
  position!: number;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: DisplayMediaEntity })
  media!: DisplayMediaEntity;
}

export class DisplayMediaPlaylistEntity extends DisplayMediaPlaylistBaseEntity {
  @ApiProperty({ type: [DisplayMediaPlaylistItemEntity] })
  items!: DisplayMediaPlaylistItemEntity[];
}

export class DisplayMediaPlaylistListEntity extends DisplayMediaPageEntity {
  @ApiProperty({ type: [DisplayMediaPlaylistSummaryEntity] })
  items!: DisplayMediaPlaylistSummaryEntity[];
}

const mediaContent = Object.fromEntries(
  ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"].map(
    (mime) => [mime, { schema: { type: "string", format: "binary" } }],
  ),
);

export const displayMediaContentResponse = {
  content: mediaContent,
  headers: {
    "Content-Disposition": { schema: { type: "string" } },
    "Cache-Control": { schema: { type: "string", enum: ["private, max-age=3600"] } },
    ETag: { schema: { type: "string" } },
    "Content-Length": { schema: { type: "integer" } },
  },
};

export const displayMediaPartialContentResponse = {
  ...displayMediaContentResponse,
  status: 206,
  description: "Intervalo de bytes do arquivo.",
  headers: {
    ...displayMediaContentResponse.headers,
    "Content-Range": { schema: { type: "string" } },
  },
};
