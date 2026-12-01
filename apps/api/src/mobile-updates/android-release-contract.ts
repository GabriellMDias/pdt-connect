import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

class AndroidReleaseArtifactEntity {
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

export class AndroidLatestReleaseEntity extends AndroidReleaseArtifactEntity {
  @ApiProperty()
  required!: boolean;
}

export class AndroidAdminReleaseEntity extends AndroidReleaseArtifactEntity {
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

export class AndroidReleaseErrorEntity {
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

export const apkAttachmentContent = {
  "application/vnd.android.package-archive": {
    schema: { type: "string", format: "binary" },
  },
};

export const apkAttachmentHeaders = {
  "Content-Disposition": { schema: { type: "string" } },
  "Content-Length": { schema: { type: "integer" } },
};

export const apkRangeHeaders = {
  ...apkAttachmentHeaders,
  "Content-Range": { schema: { type: "string" } },
};
