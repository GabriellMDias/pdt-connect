import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Permission, PermissionSourceType } from "@prisma/client";

export class PermissionEntity implements Permission {
  @ApiProperty({ type: 'integer' })
  id: number;

  @ApiProperty()
  code: string;

  @ApiProperty()
  label: string;

  @ApiProperty()
  useStorePermission: boolean;

  @ApiProperty({ description: 'Grupo persistido sem espaços externos ou fallback pelo prefixo do código.' })
  groupPath: string;

  @ApiProperty({ enum: PermissionSourceType })
  sourceType: PermissionSourceType;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  sourceId: string | null;

  @ApiProperty()
  active: boolean;
}

export class PermissionErrorEntity {
  @ApiProperty({ type: 'integer' })
  statusCode: number;

  @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] })
  message: string | string[];

  @ApiPropertyOptional()
  error?: string;
}

export class PermissionNotFoundEntity extends PermissionErrorEntity {
  @ApiPropertyOptional({ enum: ['permission_user_not_found'], description: 'Presente quando o usuário não existe. Ausente para códigos de permissão inválidos.' })
  code?: string;
}
