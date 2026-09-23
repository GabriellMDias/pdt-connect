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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permissions, PermissionsAny } from 'src/auth/decorators/permissions.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { DataDictionaryIntrospectionService } from './data-dictionary-introspection.service';
import { DataDictionaryService } from './data-dictionary.service';
import { PrismaDictionarySyncService } from './prisma-dictionary-sync.service';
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
} from './dto/data-dictionary.dto';

@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
export class DataDictionaryController {
  constructor(
    private readonly service: DataDictionaryService,
    private readonly introspection: DataDictionaryIntrospectionService,
    private readonly sync: PrismaDictionarySyncService,
  ) {}

  @Get('sync/status')
  @PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
  syncStatus() { return this.sync.status(); }

  @Post('sync/pdt-connect')
  @Permissions('data-dictionary:manter')
  synchronize() { return this.sync.synchronize(); }

  @Post('entities/:id/refresh')
  @Permissions('data-dictionary:manter')
  async refresh(@Param('id', ParseIntPipe) id: number) {
    const entity = await this.service.getEntity(id);
    if (entity.prismaModel) {
      await this.sync.synchronize();
      return this.service.getEntity(id);
    }
    return this.service.refreshEntity(id);
  }

  @Get('introspection/schemas')
  @PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
  @ApiOperation({ summary: 'Listar schemas permitidos de uma fonte' })
  listSchemas(@Query() query: SourceQueryDto) {
    return this.introspection.listSchemas(query.source);
  }

  @Get('introspection/objects')
  @PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
  @ApiOperation({ summary: 'Listar tabelas e views permitidas de um schema' })
  listObjects(@Query() query: ObjectsQueryDto) {
    return this.introspection.listObjects(query.source, query.schemaName);
  }

  @Post('introspection/preview')
  @Permissions('data-dictionary:manter')
  @ApiOperation({ summary: 'Visualizar metadados detectados sem persisti-los' })
  preview(@Body() dto: IntrospectionPreviewDto) {
    return this.introspection.preview(
      dto.source,
      dto.schemaName,
      dto.objectName,
    );
  }

  @Get('entities')
  @PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
  @ApiOperation({ summary: 'Listar entidades do Dicionário de Dados' })
  listEntities(@Query() query: ListDataDictionaryEntitiesDto) {
    return this.service.listEntities(query);
  }

  @Post('entities/import')
  @Permissions('data-dictionary:manter')
  @ApiOperation({ summary: 'Confirmar importação de uma tabela ou view' })
  importEntity(@Body() dto: ImportDataDictionaryEntityDto) {
    return this.service.importEntity(dto);
  }

  @Get('entities/:id')
  @PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
  @ApiOperation({ summary: 'Consultar entidade, campos e relações' })
  getEntity(@Param('id', ParseIntPipe) id: number) {
    return this.service.getEntity(id);
  }

  @Patch('entities/:id')
  @Permissions('data-dictionary:manter')
  @ApiOperation({ summary: 'Editar metadados de uma entidade' })
  updateEntity(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDataDictionaryEntityDto,
  ) {
    return this.service.updateEntity(id, dto);
  }

  @Patch('fields/:id')
  @Permissions('data-dictionary:manter')
  @ApiOperation({ summary: 'Editar metadados de um campo' })
  updateField(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDataDictionaryFieldDto,
  ) {
    return this.service.updateField(id, dto);
  }

  @Get('relations')
  @PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
  @ApiOperation({ summary: 'Listar relações do Dicionário de Dados' })
  listRelations(@Query() query: ListDataDictionaryRelationsDto) {
    return this.service.listRelations(query);
  }

  @Post('relations')
  @Permissions('data-dictionary:manter')
  @ApiOperation({ summary: 'Criar uma relação entre entidades e campos' })
  createRelation(@Body() dto: CreateDataDictionaryRelationDto) {
    return this.service.createRelation(dto);
  }

  @Patch('relations/:id')
  @Permissions('data-dictionary:manter')
  @ApiOperation({ summary: 'Editar ou ativar/desativar uma relação' })
  updateRelation(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDataDictionaryRelationDto,
  ) {
    return this.service.updateRelation(id, dto);
  }
}
