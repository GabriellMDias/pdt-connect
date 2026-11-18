import { ApiProperty } from "@nestjs/swagger";

export class LauncherMenuSectionEntity {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ description: "Chave estável menu-section:UUID usada pelos destinos dinâmicos." })
  key: string;

  @ApiProperty({ type: String, nullable: true })
  parentMenuKey: string | null;

  @ApiProperty()
  label: string;

  @ApiProperty({ description: "Texto persistido; a lista também pode conter valores legados fora do catálogo de criação." })
  iconKey: string;

  @ApiProperty({ type: "integer" })
  sortOrder: number;

  @ApiProperty({ format: "date-time" })
  createdAt: string;

  @ApiProperty({ format: "date-time" })
  updatedAt: string;
}

export class LauncherMenuSectionDeletedEntity {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ type: Boolean, oneOf: [{ type: "boolean", enum: [true] }] })
  deleted: boolean;
}
