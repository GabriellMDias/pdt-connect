import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class GoogleDriveBackupFileEntity {
  @ApiProperty({ enum: ['complete', 'database'] })
  kind!: 'complete' | 'database';

  @ApiProperty()
  verified!: boolean;

  @ApiProperty({ enum: ['offline', 'database'] })
  restoreMode!: 'offline' | 'database';

  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({
    description: "Data de criacao (ISO 8601).",
  })
  createdTime?: string | null;

  @ApiPropertyOptional({
    description: "Tamanho do arquivo em bytes.",
    type: Number,
  })
  sizeBytes?: number | null;
}
