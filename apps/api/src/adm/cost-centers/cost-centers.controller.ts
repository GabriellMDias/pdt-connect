import { Controller, Get, Post, Body, Patch, Param, Delete, ParseIntPipe, NotFoundException, UseGuards } from '@nestjs/common';
import { CostCentersService } from './cost-centers.service';
import { CreateCostCenterDto } from './dto/create-cost-center.dto';
import { UpdateCostCenterDto } from './dto/update-cost-center.dto';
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
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CostCenterEntity, CostCenterErrorEntity } from './entities/cost-center.entity';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { CostCenterVrEntity } from './entities/cost-center-vr.entity';
import { CostCenterTypeEntity, CostCenterTypeRecordEntity } from './entities/cost-center-type.entity';
import { CreateCostCenterTypeDto } from './dto/create-cost-center-type.dto';
import { UpdateCostCenterTypeDto } from './dto/update-cost-center-type.dto';
import { CostCenterTypeVrEntity } from './entities/cost-center-type-vr.entity';
import { CostCenterSnkEntity } from './entities/cost-center-snk.entity';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { Permissions } from 'src/auth/decorators/permissions.decorator';

@Controller('cost-centers')
@ApiTags('cost-centers')
export class CostCentersController {
  constructor(private readonly costCentersService: CostCentersService) {}

  @Post()
  @ApiOperation({ summary: 'Cadastrar um centro de custo no banco próprio' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiConflictResponse({ type: CostCenterErrorEntity })
  @ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({type: CostCenterEntity})
  async createCostCenter(@Body() createCostCenterDto: CreateCostCenterDto) {
    return this.costCentersService.createCostCenter(createCostCenterDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar os centros de custo cadastrados no banco próprio' })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({type: CostCenterEntity, isArray: true})
  async findAllCostCenters() {
    return this.costCentersService.findAllCostCenters();
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar campos de um centro de custo pelo ID atual' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  @ApiConflictResponse({ type: CostCenterErrorEntity })
  @ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({type: CostCenterEntity})
  updateCostCenter(@Param('id', ParseIntPipe) id: number, @Body() updateCostCenterDto: UpdateCostCenterDto) {
    return this.costCentersService.updateCostCenter(id, updateCostCenterDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Excluir um centro de custo e retornar o registro removido' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({type: CostCenterEntity})
  removeCostCenter(@Param('id', ParseIntPipe) id: number) {
    return this.costCentersService.removeCostCenter(id);
  }

  @Post('get-cost-center-vr')
  @ApiOkResponse({type: CostCenterVrEntity, isArray: true})
  async getCostCenterFromVR() {
    return this.costCentersService.getCostCenterFromVR()
  }

  @Post('get-cost-center-snk')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('cost-center-types:editar')
  @ApiOkResponse({type: CostCenterSnkEntity, isArray: true})
  async getCostCenterFromSnk() {
    return this.costCentersService.getCostCenterFromSankhya()
  }

  @Post('get-cost-center-type-vr')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('cost-center-types:editar')
  @ApiOkResponse({type: CostCenterTypeVrEntity, isArray: true})
  async getCostCenterTypeFromVR() {
    return this.costCentersService.getCostCenterTypeFromVR()
  }

  @Post('create-cost-center-type')
  @ApiOperation({ summary: 'Criar tipo de rateio e sincronizar os itens com o ERP' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiForbiddenResponse({ type: CostCenterErrorEntity })
  @ApiConflictResponse({ type: CostCenterErrorEntity })
  @ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('cost-center-types:incluir')
  @ApiCreatedResponse({type: CostCenterTypeRecordEntity})
  async createCostCenterType(@Body() createCostCenterTypeDto: CreateCostCenterTypeDto) {
    return this.costCentersService.createCostCenterType(createCostCenterTypeDto);
  }

  @Patch('update-cost-center-type/:id')
  @ApiOperation({ summary: 'Editar tipo de rateio e sincronizar os campos enviados com o ERP' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiForbiddenResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  @ApiConflictResponse({ type: CostCenterErrorEntity })
  @ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('cost-center-types:editar')
  @ApiOkResponse({type: CostCenterTypeRecordEntity})
  async updateCostCenterType(@Param('id', ParseIntPipe) id: number, @Body() updateCostCenterTypeDto: UpdateCostCenterTypeDto) {
    return this.costCentersService.updateCostCenterType(id, updateCostCenterTypeDto);
  }

  @Delete('delete-cost-center-type/:id')
  @ApiOperation({ summary: 'Excluir o tipo de rateio no banco próprio' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiForbiddenResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('cost-center-types:excluir')
  @ApiOkResponse({type: CostCenterTypeRecordEntity})
  async removeCostCenterType(@Param('id', ParseIntPipe) id: number) {
    return this.costCentersService.removeCostCenterType(id);
  }

  @Get('find-all-cost-center-types')
  @ApiOperation({ summary: 'Listar os tipos de rateio com os itens do banco próprio' })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiForbiddenResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('cost-center-types:consultar')
  @ApiOkResponse({type: CostCenterTypeEntity, isArray: true})
  async findAllCostCenterTypes() {
    return this.costCentersService.findAllCostCenterTypes();
  }

  @Get('find-one-cost-center-type/:id')
  @ApiOperation({ summary: 'Consultar os campos de um tipo de rateio pelo ID' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiForbiddenResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('cost-center-types:consultar')
  @ApiOkResponse({type: CostCenterTypeRecordEntity, description: 'Objeto com os campos do tipo. Retorno vazio com status 200 quando o ID não existe.'})
  async findOneCostCenterType(@Param('id', ParseIntPipe) id: number) {
    return this.costCentersService.findOneCostCenterType(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar um centro de custo pelo ID' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({type: CostCenterEntity})
  async findOneCostCenter(@Param('id', ParseIntPipe) id: number) {
    const costCenter = await this.costCentersService.findOneCostCenter(id);

    if(!costCenter) {
      throw new NotFoundException(`Cost center with ${id} does not exist.`)
    }

    return costCenter
  }
}
