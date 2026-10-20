import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class GoogleDriveBackupConfigEntity {
  @ApiProperty({ description: 'Prontidão do backup completo criptografado; nunca retorna a chave.' })
  fullBackup!: { ready: boolean; message: string };

  @ApiProperty()
  retentionCount!: number;

  @ApiProperty()
  hasClientId!: boolean;

  @ApiProperty()
  hasClientSecret!: boolean;

  @ApiProperty()
  hasRefreshToken!: boolean;

  @ApiProperty()
  hasFolderId!: boolean;

  @ApiPropertyOptional()
  clientIdPreview?: string | null;

  @ApiPropertyOptional()
  clientSecretPreview?: string | null;

  @ApiPropertyOptional()
  refreshTokenPreview?: string | null;

  @ApiPropertyOptional({
    description: "ID da pasta de destino no Google Drive.",
  })
  folderId?: string | null;
}
