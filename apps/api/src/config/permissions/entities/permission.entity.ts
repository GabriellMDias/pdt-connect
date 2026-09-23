import { ApiProperty } from "@nestjs/swagger";
import { Permission, PermissionSourceType } from "@prisma/client";

export class PermissionEntity implements Permission {
  @ApiProperty()
  id: number;

  @ApiProperty()
  code: string;

  @ApiProperty()
  label: string;

  @ApiProperty()
  useStorePermission: boolean;

  @ApiProperty({ required: false })
  groupPath: string | null;

  @ApiProperty({ enum: PermissionSourceType })
  sourceType: PermissionSourceType;

  @ApiProperty({ required: false })
  sourceId: string | null;

  @ApiProperty()
  active: boolean;
}
