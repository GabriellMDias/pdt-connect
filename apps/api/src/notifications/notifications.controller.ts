import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Req, Sse, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse,
  ApiInternalServerErrorResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation,
  ApiParam, ApiQuery, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { NotificationsService } from './notifications.service';
import { NotificationCountEntity, NotificationEntity, NotificationRecipientEntity, NotificationsPageEntity } from './entities/notification.entity';
import { CostCenterErrorEntity } from 'src/adm/cost-centers/entities/cost-center.entity';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { MarkNotificationReadDto } from './dto/mark-notification-read.dto';

@Controller('notifications')
@ApiTags('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('me')
  @ApiOperation({ summary: 'Listar as notificações da própria identidade', description: 'Retorna somente os vínculos do usuário autenticado, ordenados pela criação da notificação. page/limit são normalizados pelo controller e serviço; unreadCount considera todos os vínculos não lidos, fora da paginação.' })
  @ApiQuery({ name: 'page', required: false, type: String, description: 'Padrão 1; conversão numérica, piso e fallback de valores não finitos.' })
  @ApiQuery({ name: 'limit', required: false, type: String, description: 'Padrão 10; controller limita entre 1 e 100. Valores não finitos após essa etapa recebem fallback 10 no serviço.' })
  @ApiOkResponse({ type: NotificationsPageEntity })
  findMine(@Req() req: any, @Query('page') page?: string, @Query('limit') limit?: string) {
    const pageNumber = Math.max(1, Number(page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(limit ?? 10)));
    return this.notificationsService.findMyNotifications(Number(req.user?.id), pageNumber, pageSize);
  }

  @Sse('stream')
  @ApiOperation({ summary: 'Receber eventos SSE da própria identidade', description: 'Conexão text/event-stream autenticada ao abrir. Aceita Bearer ou token na query para o EventSource existente. Eventos notification.created/updated/deleted carregam JSON; ping tem data vazia a cada 25 segundos. O Subject é local ao processo, sem replay ou revalidação periódica da identidade.' })
  @ApiQuery({ name: 'token', required: false, type: String, description: 'JWT de usuário usado pelo EventSource; nunca inclua credenciais reais em exemplos ou evidências.' })
  @ApiOkResponse({ content: { 'text/event-stream': { schema: { type: 'string' } } } })
  stream(@Req() req: any) {
    return this.notificationsService.stream(Number(req.user?.id));
  }

  @Patch(':notificationId/read')
  @ApiOperation({ summary: 'Marcar ou desmarcar a leitura do próprio vínculo', description: 'read=true grava o instante atual; false grava NULL. Um vínculo ausente ou pertencente somente a outro usuário retorna 404.' })
  @ApiParam({ name: 'notificationId', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  @ApiOkResponse({ type: NotificationRecipientEntity })
  markRead(
    @Param('notificationId', ParseIntPipe) notificationId: number,
    @Body() dto: MarkNotificationReadDto,
    @Req() req: any
  ) {
    return this.notificationsService.markAsRead(Number(req.user?.id), notificationId, dto.read);
  }

  @Patch('me/read-all')
  @ApiOperation({ summary: 'Marcar todos os próprios vínculos não lidos', description: 'Atualiza apenas readAt NULL do usuário autenticado e retorna a contagem, inclusive zero na repetição.' })
  @ApiOkResponse({ type: NotificationCountEntity })
  markAllRead(@Req() req: any) {
    return this.notificationsService.markAllAsRead(Number(req.user?.id));
  }

  @Delete(':notificationId')
  @ApiOperation({ summary: 'Remover somente o próprio vínculo de uma notificação', description: 'Não apaga o conteúdo compartilhado nem vínculos de outros usuários. Ausente ou pertencente só a outro usuário retorna count=0 com 200; o evento de exclusão ainda é emitido para quem chamou.' })
  @ApiParam({ name: 'notificationId', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiOkResponse({ type: NotificationCountEntity })
  deleteNotification(@Param('notificationId', ParseIntPipe) notificationId: number, @Req() req: any) {
    return this.notificationsService.deleteForUser(Number(req.user?.id), notificationId);
  }

  @Post()
  @ApiOperation({ summary: 'Criar notificação e vínculos para os IDs informados', description: 'O contrato atual exige apenas JWT, sem permissão adicional ou escopo de loja/destinatário. A gravação aninhada é atômica; IDs repetidos retornam 409 e FK inexistente retorna 400. Eventos são emitidos após gravar. O envio de e-mail, se habilitado por parâmetro, não é aguardado e sua falha não desfaz a criação.' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiConflictResponse({ type: CostCenterErrorEntity })
  @ApiCreatedResponse({ type: NotificationEntity })
  create(@Body() dto: CreateNotificationDto) {
    return this.notificationsService.create(dto);
  }
}
