import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

class DisplayReleaseArtifactEntity {
  @ApiProperty({ type: String, enum: ["pdt-display"] })
  product!: "pdt-display";

  @ApiProperty({ type: String, enum: ["android"] })
  platform!: "android";

  @ApiProperty()
  versionName!: string;

  @ApiProperty({ type: "integer" })
  buildNumber!: number;

  @ApiProperty({ type: "integer", description: "Mesmo valor de buildNumber." })
  versionCode!: number;

  @ApiProperty({ type: String, nullable: true })
  changelog!: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  publishedAt!: string | null;

  @ApiProperty({ type: "integer" })
  fileSizeBytes!: number;

  @ApiProperty({ pattern: "^[a-f0-9]{64}$" })
  sha256!: string;

  @ApiProperty({ format: "uri" })
  downloadUrl!: string;
}

export class DisplayLatestReleaseEntity extends DisplayReleaseArtifactEntity {
  @ApiProperty()
  required!: boolean;
}

export class DisplayDeviceReleaseEntity extends DisplayLatestReleaseEntity {
  @ApiProperty({ format: "date-time" })
  serverTime!: string;
}

export class DisplayAdminReleaseEntity extends DisplayReleaseArtifactEntity {
  @ApiProperty({ type: "integer" })
  id!: number;

  @ApiProperty()
  isPublished!: boolean;

  @ApiProperty()
  isLatest!: boolean;

  @ApiProperty()
  isRequired!: boolean;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty()
  originalFilename!: string;

  @ApiProperty()
  downloadFilename!: string;

  @ApiProperty()
  mimeType!: string;

  @ApiProperty({ format: "uri" })
  latestDownloadUrl!: string;

  @ApiProperty({ type: "integer", nullable: true })
  createdByUserId!: number | null;

  @ApiProperty({ type: String, nullable: true })
  createdByUserName!: string | null;
}

export class DisplayReleaseErrorEntity {
  @ApiProperty({
    oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
  })
  message!: string | string[];

  @ApiPropertyOptional({ type: "integer" })
  statusCode?: number;

  @ApiPropertyOptional()
  error?: string;

  @ApiPropertyOptional()
  code?: string;
}

export const displayApkContent = Object.fromEntries(
  ["application/vnd.android.package-archive", "application/zip", "application/octet-stream"].map(
    (type) => [type, { schema: { type: "string", format: "binary" } }],
  ),
);

export const adminDisplayApkContent = {
  "application/vnd.android.package-archive": displayApkContent["application/vnd.android.package-archive"],
};

export const displayApkAttachmentHeaders = {
  "Content-Disposition": { schema: { type: "string" } },
  "Content-Length": { schema: { type: "integer" } },
};

export const displayApkRangeHeaders = {
  ...displayApkAttachmentHeaders,
  "Content-Range": { schema: { type: "string" } },
};

export function publicDisplayApkHeaders(cacheControl: string) {
  return {
    ...displayApkAttachmentHeaders,
    ETag: { schema: { type: "string", pattern: '^"[a-f0-9]{64}"$' } },
    "Cache-Control": { schema: { type: "string", enum: [cacheControl] } },
  };
}
