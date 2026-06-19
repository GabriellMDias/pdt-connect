import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Permissions } from 'src/auth/decorators/permissions.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import {
  CreateSpedAnalysisGroupDto,
  UpdateSpedAnalysisGroupActiveDto,
  UpdateSpedAnalysisGroupDto,
} from './dto/sped-analysis-group.dto';
import { SpedAnalysisGroupsService } from './sped-analysis-groups.service';

@ApiTags('Analysis SPED Groups')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/groups')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class SpedAnalysisGroupsController {
  constructor(private readonly service: SpedAnalysisGroupsService) {}

  @Get()
  @Permissions('sped:consultarRegras')
  @ApiOperation({ summary: 'Listar grupos configuraveis de analises SPED' })
  @ApiOkResponse({ type: Object, isArray: true })
  list() {
    return this.service.list();
  }

  @Get(':id')
  @Permissions('sped:consultarRegras')
  @ApiOperation({ summary: 'Consultar grupo de analises SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  get(@Param('id', ParseIntPipe) id: number) {
    return this.service.get(id);
  }

  @Post()
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Criar grupo configuravel de analises SPED' })
  @ApiOkResponse({ type: Object })
  create(@Body() dto: CreateSpedAnalysisGroupDto, @Req() req: any) {
    return this.service.create(dto, getUserId(req));
  }

  @Patch(':id')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Editar metadados do grupo SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSpedAnalysisGroupDto,
    @Req() req: any,
  ) {
    return this.service.update(id, dto, getUserId(req));
  }

  @Patch(':id/active')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Ativar ou inativar grupo SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  updateActive(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSpedAnalysisGroupActiveDto,
    @Req() req: any,
  ) {
    return this.service.updateActive(id, dto, getUserId(req));
  }

  @Delete(':id')
  @Permissions('sped:editarRegras')
  @ApiOperation({
    summary:
      'Excluir fisicamente grupo sem dependencias ou arquivar quando houver regras vinculadas',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.remove(id, getUserId(req));
  }
}

function getUserId(req: any): number | null {
  const id = Number(req.user?.id ?? req.user?.userId);
  return Number.isFinite(id) ? id : null;
}
