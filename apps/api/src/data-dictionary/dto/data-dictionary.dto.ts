import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import {
  DataDictionaryLogicalType,
  DataDictionaryRelationType,
  DataDictionarySource,
} from "@prisma/client";

const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_$]*$/;

export class SourceQueryDto {
  @ApiProperty({
    description:
      "Fonte de dados autorizada para introspecção ou consulta do catálogo.",
    enum: DataDictionarySource,
  })
  @IsEnum(DataDictionarySource)
  source: DataDictionarySource;
}

export class ObjectsQueryDto extends SourceQueryDto {
  @ApiProperty({
    description: "Schema permitido pela configuração da fonte.",
    type: String,
    pattern: IDENTIFIER_PATTERN.source,
  })
  @IsString()
  @Matches(IDENTIFIER_PATTERN)
  schemaName: string;
}

export class IntrospectionPreviewDto extends ObjectsQueryDto {
  @ApiProperty({
    description: "Nome físico da tabela ou view na fonte.",
    type: String,
    pattern: IDENTIFIER_PATTERN.source,
  })
  @IsString()
  @Matches(IDENTIFIER_PATTERN)
  objectName: string;
}

export class ImportFieldOverrideDto {
  @ApiProperty({
    description: "Nome físico de uma coluna detectada na fonte.",
    type: String,
    pattern: IDENTIFIER_PATTERN.source,
  })
  @IsString()
  @Matches(IDENTIFIER_PATTERN)
  columnName: string;

  @ApiPropertyOptional({
    description: "Nome amigável apresentado na interface.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  label?: string;

  @ApiPropertyOptional({
    description:
      "Descrição semântica opcional; null remove a descrição customizada.",
    type: String,
    nullable: true,
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({
    description: "Tipo semântico usado pelos consumidores do catálogo.",
    enum: DataDictionaryLogicalType,
  })
  @IsOptional()
  @IsEnum(DataDictionaryLogicalType)
  logicalType?: DataDictionaryLogicalType;

  @ApiPropertyOptional({
    description:
      "Disponibilidade para apresentação; não libera campos sensíveis.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  visible?: boolean;

  @ApiPropertyOptional({
    description: "Habilita uso em pesquisa quando permitido pelo domínio.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  searchable?: boolean;

  @ApiPropertyOptional({
    description: "Habilita uso em filtros quando permitido pelo domínio.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  filterable?: boolean;

  @ApiPropertyOptional({
    description: "Habilita ordenação quando permitido pelo domínio.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  sortable?: boolean;

  @ApiPropertyOptional({
    description:
      "Formato customizado sugerido ao consumidor; null remove o formato.",
    type: String,
    nullable: true,
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  defaultFormat?: string | null;

  @ApiPropertyOptional({
    description: "Ordem de apresentação do campo, a partir de zero.",
    type: "integer",
    minimum: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

export class ImportDataDictionaryEntityDto extends IntrospectionPreviewDto {
  @ApiProperty({
    description: "Nome amigável apresentado na interface.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  label: string;

  @ApiPropertyOptional({
    description:
      "Descrição semântica opcional; null remove a descrição customizada.",
    type: String,
    nullable: true,
    maxLength: 4000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string | null;

  @ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({
    description:
      "Ajustes dos campos detectados. A confirmação reconsulta a estrutura da fonte.",
    type: () => [ImportFieldOverrideDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportFieldOverrideDto)
  fields?: ImportFieldOverrideDto[];
}

export class ListDataDictionaryEntitiesDto {
  @ApiPropertyOptional({
    description:
      "Fonte de dados autorizada para introspecção ou consulta do catálogo.",
    enum: DataDictionarySource,
  })
  @IsOptional()
  @IsEnum(DataDictionarySource)
  source?: DataDictionarySource;

  @ApiPropertyOptional({
    description: "Busca por rótulo, schema ou nome físico.",
    type: String,
    maxLength: 200,
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === "") return undefined;
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
    return value;
  })
  @IsBoolean()
  active?: boolean;
}

export class UpdateDataDictionaryEntityDto {
  @ApiPropertyOptional({
    description: "Nome amigável apresentado na interface.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  label?: string;

  @ApiPropertyOptional({
    description:
      "Descrição semântica opcional; null remove a descrição customizada.",
    type: String,
    nullable: true,
    maxLength: 4000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string | null;

  @ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateDataDictionaryFieldDto {
  @ApiPropertyOptional({
    description: "Nome amigável apresentado na interface.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  label?: string;

  @ApiPropertyOptional({
    description:
      "Descrição semântica opcional; null remove a descrição customizada.",
    type: String,
    nullable: true,
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({
    description: "Tipo semântico usado pelos consumidores do catálogo.",
    enum: DataDictionaryLogicalType,
  })
  @IsOptional()
  @IsEnum(DataDictionaryLogicalType)
  logicalType?: DataDictionaryLogicalType;

  @ApiPropertyOptional({
    description:
      "Disponibilidade para apresentação; não libera campos sensíveis.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  visible?: boolean;

  @ApiPropertyOptional({
    description: "Habilita uso em pesquisa quando permitido pelo domínio.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  searchable?: boolean;

  @ApiPropertyOptional({
    description: "Habilita uso em filtros quando permitido pelo domínio.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  filterable?: boolean;

  @ApiPropertyOptional({
    description: "Habilita ordenação quando permitido pelo domínio.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  sortable?: boolean;

  @ApiPropertyOptional({
    description:
      "Formato customizado sugerido ao consumidor; null remove o formato.",
    type: String,
    nullable: true,
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  defaultFormat?: string | null;

  @ApiPropertyOptional({
    description: "Ordem de apresentação do campo, a partir de zero.",
    type: "integer",
    minimum: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

export class ListDataDictionaryRelationsDto {
  @ApiPropertyOptional({
    description: "Entidade cujas relações serão listadas.",
    type: "integer",
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  entityId?: number;
}

export class CreateDataDictionaryRelationDto {
  @ApiProperty({
    description: "Nome da relação, único por entidade de origem.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiProperty({
    description: "Entidade de origem da relação.",
    type: "integer",
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  sourceEntityId: number;

  @ApiProperty({
    description: "Campo da entidade de origem.",
    type: "integer",
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  sourceFieldId: number;

  @ApiProperty({
    description: "Entidade de destino da relação.",
    type: "integer",
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  targetEntityId: number;

  @ApiProperty({
    description: "Campo da entidade de destino.",
    type: "integer",
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  targetFieldId: number;

  @ApiProperty({
    description: "Cardinalidade lógica da relação.",
    enum: DataDictionaryRelationType,
  })
  @IsEnum(DataDictionaryRelationType)
  relationType: DataDictionaryRelationType;

  @ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateDataDictionaryRelationDto {
  @ApiPropertyOptional({
    description: "Nome da relação, único por entidade de origem.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({
    description: "Entidade de origem da relação.",
    type: "integer",
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  sourceEntityId?: number;

  @ApiPropertyOptional({
    description: "Campo da entidade de origem.",
    type: "integer",
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  sourceFieldId?: number;

  @ApiPropertyOptional({
    description: "Entidade de destino da relação.",
    type: "integer",
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  targetEntityId?: number;

  @ApiPropertyOptional({
    description: "Campo da entidade de destino.",
    type: "integer",
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  targetFieldId?: number;

  @ApiPropertyOptional({
    description: "Cardinalidade lógica da relação.",
    enum: DataDictionaryRelationType,
  })
  @IsOptional()
  @IsEnum(DataDictionaryRelationType)
  relationType?: DataDictionaryRelationType;

  @ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
