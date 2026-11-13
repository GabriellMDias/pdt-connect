# NotificationsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/notifications/notifications.controller.ts)

## GET /api/notifications/me

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findMine` (linha 16).

```ts
@Controller('notifications')
@ApiTags('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Get('me')
@ApiOkResponse({ schema: { example: { items: [{ id: 1 }], page: 1, pageSize: 10, total: 1, totalPages: 1, unreadCount: 1 } } })
findMine(@Req() req: any, @Query('page') page?: string, @Query('limit') limit?: string)
```

## PATCH /api/notifications/:notificationId/read

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `markRead` (linha 29).

```ts
@Controller('notifications')
@ApiTags('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Patch(':notificationId/read')
@ApiOkResponse({ type: NotificationRecipientEntity })
markRead(@Param('notificationId', ParseIntPipe) notificationId: number, @Body() dto: MarkNotificationReadDto, @Req() req: any)
```

## PATCH /api/notifications/me/read-all

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `markAllRead` (linha 39).

```ts
@Controller('notifications')
@ApiTags('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Patch('me/read-all')
@ApiOkResponse({ schema: { example: { count: 3 } } })
markAllRead(@Req() req: any)
```

## DELETE /api/notifications/:notificationId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `deleteNotification` (linha 45).

```ts
@Controller('notifications')
@ApiTags('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Delete(':notificationId')
@ApiOkResponse({ schema: { example: { count: 1 } } })
deleteNotification(@Param('notificationId', ParseIntPipe) notificationId: number, @Req() req: any)
```

## POST /api/notifications

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 51).

```ts
@Controller('notifications')
@ApiTags('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Post()
@ApiCreatedResponse({ type: NotificationEntity })
create(@Body() dto: CreateNotificationDto)
```
