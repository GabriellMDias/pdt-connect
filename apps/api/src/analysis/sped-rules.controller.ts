import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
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
  CreateSpedRuleDraftDto,
  PublishSpedRuleVersionDto,
  RollbackSpedRuleDto,
  RunSpedRuleTestDto,
  SpedRuleHistoryQueryDto,
  UpdateSpedRuleActiveDto,
  UpdateSpedRuleModeDto,
} from './dto/sped-rule-admin.dto';
import { SpedRuleTestRunService } from './sped-rule-test-run.service';
import { SpedRulesService } from './sped-rules.service';

@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class SpedRulesController {
  constructor(
    private readonly service: SpedRulesService,
    private readonly testRunService: SpedRuleTestRunService,
  ) {}

  @Get()
  @Permissions('sped:consultarRegras')
  @ApiOperation({ summary: 'Listar regras SPED configuraveis' })
  @ApiOkResponse({ type: Object, isArray: true })
  list() {
    return this.service.list();
  }

  @Get(':id')
  @Permissions('sped:consultarRegras')
  @ApiOperation({ summary: 'Consultar uma regra SPED configuravel' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  get(@Param('id', ParseIntPipe) id: number) {
    return this.service.get(id);
  }

  @Post(':id/draft')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Criar nova versao DRAFT de regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  createDraft(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateSpedRuleDraftDto,
    @Req() req: any,
  ) {
    return this.service.createDraft(id, dto, getUserId(req));
  }

  @Post(':id/publish')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Publicar uma versao DRAFT de regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  publish(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PublishSpedRuleVersionDto,
    @Req() req: any,
  ) {
    return this.service.publish(id, dto, getUserId(req));
  }

  @Post(':id/rollback')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Voltar a versao atual para uma publicada anterior' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  rollback(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RollbackSpedRuleDto,
    @Req() req: any,
  ) {
    return this.service.rollback(id, dto, getUserId(req));
  }

  @Patch(':id/active')
  @Permissions('sped:editarRegras')
  @ApiOperation({
    summary: 'Ativar ou desativar a regra configuravel em shadow mode',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  updateActive(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSpedRuleActiveDto,
    @Req() req: any,
  ) {
    return this.service.updateActive(id, dto, getUserId(req));
  }

  @Patch(':id/mode')
  @Permissions('sped:editarRegras')
  @ApiOperation({
    summary: 'Alterar modo operacional da regra configuravel SPED',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  updateMode(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSpedRuleModeDto,
    @Req() req: any,
  ) {
    return this.service.updateMode(id, dto, getUserId(req));
  }

  @Post(':id/test-run')
  @Permissions('sped:editarRegras', 'sped:consultarRelatorioSPED')
  @ApiOperation({ summary: 'Executar dry-run de uma versao de regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  testRun(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RunSpedRuleTestDto,
    @Req() req: any,
  ) {
    return this.testRunService.run(id, dto, getUserId(req));
  }

  @Get(':id/versions')
  @Permissions('sped:consultarRegras')
  @ApiOperation({ summary: 'Listar versoes de uma regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object, isArray: true })
  listVersions(@Param('id', ParseIntPipe) id: number) {
    return this.service.listVersions(id);
  }

  @Get(':id/audit')
  @Permissions('sped:consultarRegras')
  @ApiOperation({ summary: 'Listar auditoria de uma regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  listAudit(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: SpedRuleHistoryQueryDto,
  ) {
    return this.service.listAudit(id, query);
  }
}

function getUserId(req: any): number | null {
  const id = Number(req.user?.id ?? req.user?.userId);
  return Number.isFinite(id) ? id : null;
}
