import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import {
  DictionaryEntityDetailResponse,
  DictionaryEntitySummaryResponse,
  DictionaryErrorResponse,
  DictionaryObjectResponse,
  DictionaryPreviewResponse,
  DictionaryRelationResponse,
  DictionarySyncStatusResponse,
} from "./dto/data-dictionary-response.dto";
import {
  Permissions,
  PermissionsAny,
} from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { DataDictionaryIntrospectionService } from "./data-dictionary-introspection.service";
import { DataDictionaryService } from "./data-dictionary.service";
import { PrismaDictionarySyncService } from "./prisma-dictionary-sync.service";
import {
  CreateDataDictionaryRelationDto,
  ImportDataDictionaryEntityDto,
  IntrospectionPreviewDto,
  ListDataDictionaryEntitiesDto,
  ListDataDictionaryRelationsDto,
  ObjectsQueryDto,
  SourceQueryDto,
  UpdateDataDictionaryEntityDto,
  UpdateDataDictionaryFieldDto,
  UpdateDataDictionaryRelationDto,
} from "./dto/data-dictionary.dto";

@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
export class DataDictionaryController {
  constructor(
    private readonly service: DataDictionaryService,
    private readonly introspection: DataDictionaryIntrospectionService,
    private readonly sync: PrismaDictionarySyncService,
  ) {}

  @Get("sync/status")
  @ApiOperation({
    summary: "Consultar o estado da sincronização Prisma nesta instância",
  })
  @ApiOkResponse({ type: DictionarySyncStatusResponse })
  @PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
  syncStatus() {
    return this.sync.status();
  }

  @Post("sync/pdt-connect")
  @ApiOperation({
    summary: "Reconciliar o catálogo com o manifesto Prisma instalado",
  })
  @ApiCreatedResponse({
    type: DictionarySyncStatusResponse,
    description:
      "Sincronização concluída. Mantido o status 201 já usado pelo endpoint POST.",
  })
  @ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
  @Permissions("data-dictionary:manter")
  synchronize() {
    return this.sync.synchronize();
  }

  @Post("entities/:id/refresh")
  @ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador da entidade; convertido por ParseIntPipe.",
  })
  @ApiOperation({
    summary:
      "Atualizar a estrutura de uma entidade preservando curadoria e IDs",
  })
  @ApiCreatedResponse({ type: DictionaryEntityDetailResponse })
  @ApiNotFoundResponse({ type: DictionaryErrorResponse })
  @ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
  @Permissions("data-dictionary:manter")
  async refresh(@Param("id", ParseIntPipe) id: number) {
    const entity = await this.service.getEntity(id);
    if (entity.prismaModel) {
      await this.sync.synchronize();
      return this.service.getEntity(id);
    }
    return this.service.refreshEntity(id);
  }

  @Get("introspection/schemas")
  @ApiOkResponse({ type: [String] })
  @ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
  @PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
  @ApiOperation({ summary: "Listar schemas permitidos de uma fonte" })
  listSchemas(@Query() query: SourceQueryDto) {
    return this.introspection.listSchemas(query.source);
  }

  @Get("introspection/objects")
  @ApiOkResponse({ type: [DictionaryObjectResponse] })
  @ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
  @PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
  @ApiOperation({ summary: "Listar tabelas e views permitidas de um schema" })
  listObjects(@Query() query: ObjectsQueryDto) {
    return this.introspection.listObjects(query.source, query.schemaName);
  }

  @Post("introspection/preview")
  @ApiCreatedResponse({
    type: DictionaryPreviewResponse,
    description: "Prévia sem persistência; mantido o status 201 existente.",
  })
  @ApiNotFoundResponse({ type: DictionaryErrorResponse })
  @ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
  @Permissions("data-dictionary:manter")
  @ApiOperation({ summary: "Visualizar metadados detectados sem persisti-los" })
  preview(@Body() dto: IntrospectionPreviewDto) {
    return this.introspection.preview(
      dto.source,
      dto.schemaName,
      dto.objectName,
    );
  }

  @Get("entities")
  @ApiOkResponse({ type: [DictionaryEntitySummaryResponse] })
  @PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
  @ApiOperation({ summary: "Listar entidades do Dicionário de Dados" })
  listEntities(@Query() query: ListDataDictionaryEntitiesDto) {
    return this.service.listEntities(query);
  }

  @Post("entities/import")
  @ApiCreatedResponse({ type: DictionaryEntityDetailResponse })
  @ApiConflictResponse({ type: DictionaryErrorResponse })
  @ApiNotFoundResponse({ type: DictionaryErrorResponse })
  @ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
  @Permissions("data-dictionary:manter")
  @ApiOperation({ summary: "Confirmar importação de uma tabela ou view" })
  importEntity(@Body() dto: ImportDataDictionaryEntityDto) {
    return this.service.importEntity(dto);
  }

  @Get("entities/:id")
  @ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador da entidade; convertido por ParseIntPipe.",
  })
  @ApiOkResponse({ type: DictionaryEntityDetailResponse })
  @ApiNotFoundResponse({ type: DictionaryErrorResponse })
  @PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
  @ApiOperation({ summary: "Consultar entidade, campos e relações" })
  getEntity(@Param("id", ParseIntPipe) id: number) {
    return this.service.getEntity(id);
  }

  @Patch("entities/:id")
  @ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador da entidade; convertido por ParseIntPipe.",
  })
  @ApiOkResponse({ type: DictionaryEntityDetailResponse })
  @ApiNotFoundResponse({ type: DictionaryErrorResponse })
  @Permissions("data-dictionary:manter")
  @ApiOperation({ summary: "Editar metadados de uma entidade" })
  updateEntity(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateDataDictionaryEntityDto,
  ) {
    return this.service.updateEntity(id, dto);
  }

  @Patch("fields/:id")
  @ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador do campo; convertido por ParseIntPipe.",
  })
  @ApiOkResponse({ type: DictionaryEntityDetailResponse })
  @ApiNotFoundResponse({ type: DictionaryErrorResponse })
  @Permissions("data-dictionary:manter")
  @ApiOperation({ summary: "Editar metadados de um campo" })
  updateField(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateDataDictionaryFieldDto,
  ) {
    return this.service.updateField(id, dto);
  }

  @Get("relations")
  @ApiOkResponse({ type: [DictionaryRelationResponse] })
  @PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
  @ApiOperation({ summary: "Listar relações do Dicionário de Dados" })
  listRelations(@Query() query: ListDataDictionaryRelationsDto) {
    return this.service.listRelations(query);
  }

  @Post("relations")
  @ApiCreatedResponse({ type: DictionaryRelationResponse })
  @ApiNotFoundResponse({ type: DictionaryErrorResponse })
  @ApiConflictResponse({ type: DictionaryErrorResponse })
  @Permissions("data-dictionary:manter")
  @ApiOperation({ summary: "Criar uma relação entre entidades e campos" })
  createRelation(@Body() dto: CreateDataDictionaryRelationDto) {
    return this.service.createRelation(dto);
  }

  @Patch("relations/:id")
  @ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador da relação; convertido por ParseIntPipe.",
  })
  @ApiOkResponse({ type: DictionaryRelationResponse })
  @ApiNotFoundResponse({ type: DictionaryErrorResponse })
  @ApiConflictResponse({ type: DictionaryErrorResponse })
  @Permissions("data-dictionary:manter")
  @ApiOperation({ summary: "Editar ou ativar/desativar uma relação" })
  updateRelation(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateDataDictionaryRelationDto,
  ) {
    return this.service.updateRelation(id, dto);
  }
}
