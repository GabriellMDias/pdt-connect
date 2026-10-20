import { ApiProperty } from "@nestjs/swagger";

export class GoogleDriveBackupTestEntity {
  @ApiProperty({ enum: ['drive-read-write'], description: 'Teste de gravação, leitura e exclusão; não substitui ensaio de restauração.' })
  verification!: 'drive-read-write';

  @ApiProperty()
  ok!: boolean;

  @ApiProperty()
  folderId!: string;

  @ApiProperty()
  folderName!: string;
}
