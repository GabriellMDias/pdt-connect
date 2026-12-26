import { Controller, Get, Post, Body, Patch, Param, Delete, ParseIntPipe, NotFoundException, UseGuards, Query, Req } from '@nestjs/common';
import { StoresService } from './stores.service';
import { CreateStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse,
  ApiForbiddenResponse, ApiInternalServerErrorResponse, ApiNotFoundResponse,
  ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { StoreEntity, StoreErrorEntity } from './entities/store.entity';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { StoreVrEntity } from './entities/store-vr.entity';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { Permissions } from 'src/auth/decorators/permissions.decorator';

@Controller('stores')
@ApiTags('stores')
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  @Post()
  @ApiOperation({ summary: 'Cadastrar uma loja no PDT', description: 'Requer stores:incluir. ID e CNPJ têm unicidade no banco próprio.' })
  @ApiBadRequestResponse({ type: StoreErrorEntity })
  @ApiUnauthorizedResponse({ type: StoreErrorEntity })
  @ApiForbiddenResponse({ type: StoreErrorEntity })
  @ApiConflictResponse({ type: StoreErrorEntity })
  @ApiInternalServerErrorResponse({ type: StoreErrorEntity })
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:incluir')
  @ApiBearerAuth()
  @ApiCreatedResponse({type: StoreEntity})
  create(@Body() createStoreDto: CreateStoreDto) {
    return this.storesService.create(createStoreDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar lojas de ID positivo em ordem crescente', description: 'Requer stores:consultar. Inclui lojas inativas e campos históricos nulos.' })
  @ApiUnauthorizedResponse({ type: StoreErrorEntity })
  @ApiForbiddenResponse({ type: StoreErrorEntity })
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:consultar')
  @ApiBearerAuth()
  @ApiOkResponse({type: StoreEntity, isArray: true})
  findAll() {
    return this.storesService.findAll();
  }

  @Get('options')
  @ApiOperation({
    summary: 'Obter opções de lojas para os seletores',
    description: 'Requer JWT. Com permissionCode, aplica as concessões da permissão informada. Sem código ou para o usuário zero, retorna as lojas de ID positivo.',
  })
  @ApiUnauthorizedResponse({ type: StoreErrorEntity })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiQuery({ name: 'permissionCode', required: false, type: String, description: 'Código único de permissão, com espaços externos removidos.' })
  @ApiOkResponse({type: StoreEntity, isArray: true})
  findOptions(@Req() req: any, @Query('permissionCode') permissionCode?: string) {
    const userId = Number(req.user?.id ?? req.user?.userId ?? 0);
    return this.storesService.findOptions(userId, permissionCode);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar uma loja pelo ID', description: 'Requer stores:consultar. A consulta individual também aceita IDs zero ou negativos já cadastrados.' })
  @ApiParam({ name: 'id', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: StoreErrorEntity })
  @ApiUnauthorizedResponse({ type: StoreErrorEntity })
  @ApiForbiddenResponse({ type: StoreErrorEntity })
  @ApiNotFoundResponse({ type: StoreErrorEntity })
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:consultar')
  @ApiBearerAuth()
  @ApiOkResponse({type: StoreEntity})
  async findOne(@Param('id', ParseIntPipe) id: number) {
    const store = await this.storesService.findOne(id);
    if(!store) {
      throw new NotFoundException(`Store with ${id} does not exist.`)
    }
    return store
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar os campos enviados de uma loja', description: 'Requer stores:editar. A troca do ID atualiza também a chave dos parâmetros vinculados. Um vínculo inconsistente impede a troca com 400. Colisão de chave retorna 409 e desfaz a alteração.' })
  @ApiParam({ name: 'id', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: StoreErrorEntity })
  @ApiUnauthorizedResponse({ type: StoreErrorEntity })
  @ApiForbiddenResponse({ type: StoreErrorEntity })
  @ApiNotFoundResponse({ type: StoreErrorEntity })
  @ApiConflictResponse({ type: StoreErrorEntity })
  @ApiInternalServerErrorResponse({ type: StoreErrorEntity })
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:editar')
  @ApiBearerAuth()
  @ApiOkResponse({type: StoreEntity})
  update(@Param('id', ParseIntPipe) id: number, 
         @Body() updateStoreDto: UpdateStoreDto) {
    return this.storesService.update(id, updateStoreDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Excluir a loja e retornar o registro removido', description: 'Requer stores:excluir. Permissões vinculadas à loja, parâmetros por loja e outras dependências restritivas impedem a exclusão. O escopo das permissões é preservado.' })
  @ApiParam({ name: 'id', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: StoreErrorEntity, description: 'ID inválido ou loja com permissões, parâmetros ou outras dependências restritivas.' })
  @ApiUnauthorizedResponse({ type: StoreErrorEntity })
  @ApiForbiddenResponse({ type: StoreErrorEntity })
  @ApiNotFoundResponse({ type: StoreErrorEntity })
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:excluir')
  @ApiBearerAuth()
  @ApiOkResponse({type: StoreEntity})
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.storesService.remove(id);
  }

  @Post('get-stores-vr')
  @ApiOperation({
    summary: 'Importar lojas do VRMaster para o PDT',
    description: 'Requer stores:editar. Em lojas existentes, atualiza somente a descrição. Lojas novas começam inativas.',
  })
  @ApiUnauthorizedResponse({ type: StoreErrorEntity })
  @ApiForbiddenResponse({ type: StoreErrorEntity })
  @ApiInternalServerErrorResponse({ type: StoreErrorEntity })
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:editar')
  @ApiBearerAuth()
  @ApiCreatedResponse({ type: StoreVrEntity, isArray: true })
  getStoresFromVR() {
    return this.storesService.getStoresFromVR();
  }
}
