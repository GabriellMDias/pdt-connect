import { ApiProperty } from "@nestjs/swagger";
import {
  AndroidAdminReleaseEntity,
  AndroidLatestReleaseEntity,
  apkAttachmentContent,
  apkAttachmentHeaders,
  apkRangeHeaders,
} from "./android-release-contract";

export class MobileLatestReleaseEntity extends AndroidLatestReleaseEntity {
  @ApiProperty({ type: String, enum: ["pdt-mobile"] })
  product!: "pdt-mobile";
}

export class MobileAdminReleaseEntity extends AndroidAdminReleaseEntity {
  @ApiProperty({ type: String, enum: ["pdt-mobile"] })
  product!: "pdt-mobile";
}

export const mobileApkResponse = {
  content: apkAttachmentContent,
  headers: {
    ...apkAttachmentHeaders,
    ETag: { schema: { type: "string" }, description: "Validador fraco do arquivo gerado pelo Express." },
  },
};

export const mobileApkPartialResponse = {
  ...mobileApkResponse,
  status: 206,
  description: "Intervalo de bytes da APK.",
  headers: { ...apkRangeHeaders, ETag: mobileApkResponse.headers.ETag },
};
