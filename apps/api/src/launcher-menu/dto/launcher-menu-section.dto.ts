import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { REPORT_LAUNCHER_ICON_KEYS } from "src/report-builder/report-launcher.constants";

export class CreateLauncherMenuSectionDto {
  @ApiProperty({ maxLength: 160, description: "Nome da seção; espaços nas pontas são removidos pelo serviço." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  label!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100, description: "Chave estática ou de seção existente; ausente, null ou vazia cria na raiz." })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  parentMenuKey?: string | null;

  @ApiProperty({ enum: REPORT_LAUNCHER_ICON_KEYS })
  @IsIn(REPORT_LAUNCHER_ICON_KEYS)
  iconKey!: (typeof REPORT_LAUNCHER_ICON_KEYS)[number];

  @ApiProperty({ type: "integer", minimum: -10_000, maximum: 10_000 })
  @IsInt()
  @Min(-10_000)
  @Max(10_000)
  sortOrder!: number;
}

export class UpdateLauncherMenuSectionDto extends PartialType(
  CreateLauncherMenuSectionDto,
) {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 160, description: "Ausente ou null preserva o nome; texto só com espaços é recusado." })
  declare label?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100, description: "Ausente preserva o pai; null ou vazia move para a raiz." })
  declare parentMenuKey?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, enum: [...REPORT_LAUNCHER_ICON_KEYS, null], description: "null passa pela validação parcial, mas a persistência atual retorna 500." })
  declare iconKey?: (typeof REPORT_LAUNCHER_ICON_KEYS)[number];

  @ApiPropertyOptional({ type: "integer", nullable: true, minimum: -10_000, maximum: 10_000, description: "null passa pela validação parcial, mas a persistência atual retorna 500." })
  declare sortOrder?: number;
}
