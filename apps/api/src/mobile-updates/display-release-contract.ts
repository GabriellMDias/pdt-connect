import { ApiProperty } from "@nestjs/swagger";
import {
  AndroidAdminReleaseEntity,
  AndroidLatestReleaseEntity,
  AndroidReleaseErrorEntity,
  apkAttachmentContent,
  apkAttachmentHeaders,
  apkRangeHeaders,
} from "./android-release-contract";

export class DisplayLatestReleaseEntity extends AndroidLatestReleaseEntity {
  @ApiProperty({ type: String, enum: ["pdt-display"] })
  product!: "pdt-display";
}

export class DisplayDeviceReleaseEntity extends DisplayLatestReleaseEntity {
  @ApiProperty({ format: "date-time" })
  serverTime!: string;
}

export class DisplayAdminReleaseEntity extends AndroidAdminReleaseEntity {
  @ApiProperty({ type: String, enum: ["pdt-display"] })
  product!: "pdt-display";
}

export class DisplayReleaseErrorEntity extends AndroidReleaseErrorEntity {}

export const displayApkContent = {
  ...apkAttachmentContent,
  "application/zip": { schema: { type: "string", format: "binary" } },
  "application/octet-stream": { schema: { type: "string", format: "binary" } },
};

export const adminDisplayApkContent = apkAttachmentContent;
export const displayApkAttachmentHeaders = apkAttachmentHeaders;
export const displayApkRangeHeaders = apkRangeHeaders;

export function publicDisplayApkHeaders(cacheControl: string) {
  return {
    ...apkAttachmentHeaders,
    ETag: { schema: { type: "string", pattern: '^"[a-f0-9]{64}"$' } },
    "Cache-Control": { schema: { type: "string", enum: [cacheControl] } },
  };
}
