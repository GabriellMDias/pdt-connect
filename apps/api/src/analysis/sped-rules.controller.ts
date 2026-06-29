import {
  Body,
  Controller,
  Delete,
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
  CreateSpedRuleDto,
  CreateSpedRuleDraftDto,
  CreateSpedRuleExceptionDto,
  DeleteSpedRuleDto,
  PublishSpedRuleVersionDto,
  RollbackSpedRuleDto,
  RunSpedRuleTestDto,
  SpedRuleHistoryQueryDto,
  UpdateSpedRuleActiveDto,
  UpdateSpedRuleDto,
  UpdateSpedRuleExceptionActiveDto,
  UpdateSpedRuleExceptionDto,
  UpdateSpedRuleGroupDto,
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

  @Post()
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Criar cadastro de analise/regra SPED' })
  @ApiOkResponse({ type: Object })
  create(@Body() dto: CreateSpedRuleDto, @Req() req: any) {
    return this.service.create(dto, getUserId(req));
  }

  @Get('field-catalog')
  @Permissions('sped:consultarRegras')
  @ApiOperation({
    summary: 'Listar catalogo de campos permitidos para regras SPED',
  })
  @ApiOkResponse({ type: Object, isArray: true })
  getFieldCatalog() {
    return this.service.getFieldCatalog();
  }

  @Get(':id')
  @Permissions('sped:consultarRegras')
  @ApiOperation({ summary: 'Consultar uma regra SPED configuravel' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  get(@Param('id', ParseIntPipe) id: number) {
    return this.service.get(id);
  }

  @Patch(':id')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Editar metadados seguros da regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSpedRuleDto,
    @Req() req: any,
  ) {
    return this.service.update(id, dto, getUserId(req));
  }

  @Delete(':id')
  @Permissions('sped:editarRegras')
  @ApiOperation({
    summary:
      'Excluir fisicamente regra sem historico fiscal ou arquivar quando houver publicacao/execucao',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DeleteSpedRuleDto,
    @Req() req: any,
  ) {
    return this.service.remove(id, dto, getUserId(req));
  }

  @Patch(':id/group')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Mover regra SPED para outro grupo configuravel' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  updateGroup(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSpedRuleGroupDto,
    @Req() req: any,
  ) {
    return this.service.updateGroup(id, dto, getUserId(req));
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

  @Get(':id/exceptions')
  @Permissions('sped:consultarRegras')
  @ApiOperation({ summary: 'Listar excecoes simples da regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object, isArray: true })
  listExceptions(@Param('id', ParseIntPipe) id: number) {
    return this.service.listExceptions(id);
  }

  @Post(':id/exceptions')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Criar excecao simples da regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: Object })
  createException(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateSpedRuleExceptionDto,
    @Req() req: any,
  ) {
    return this.service.createException(id, dto, getUserId(req));
  }

  @Patch(':id/exceptions/:exceptionId')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Editar excecao simples da regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiParam({ name: 'exceptionId', type: Number })
  @ApiOkResponse({ type: Object })
  updateException(
    @Param('id', ParseIntPipe) id: number,
    @Param('exceptionId', ParseIntPipe) exceptionId: number,
    @Body() dto: UpdateSpedRuleExceptionDto,
    @Req() req: any,
  ) {
    return this.service.updateException(id, exceptionId, dto, getUserId(req));
  }

  @Patch(':id/exceptions/:exceptionId/active')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Ativar ou inativar excecao simples da regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiParam({ name: 'exceptionId', type: Number })
  @ApiOkResponse({ type: Object })
  updateExceptionActive(
    @Param('id', ParseIntPipe) id: number,
    @Param('exceptionId', ParseIntPipe) exceptionId: number,
    @Body() dto: UpdateSpedRuleExceptionActiveDto,
    @Req() req: any,
  ) {
    return this.service.updateExceptionActive(
      id,
      exceptionId,
      dto,
      getUserId(req),
    );
  }

  @Delete(':id/exceptions/:exceptionId')
  @Permissions('sped:editarRegras')
  @ApiOperation({ summary: 'Excluir excecao simples da regra SPED' })
  @ApiParam({ name: 'id', type: Number })
  @ApiParam({ name: 'exceptionId', type: Number })
  @ApiOkResponse({ type: Object })
  removeException(
    @Param('id', ParseIntPipe) id: number,
    @Param('exceptionId', ParseIntPipe) exceptionId: number,
    @Req() req: any,
  ) {
    return this.service.removeException(id, exceptionId, getUserId(req));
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
