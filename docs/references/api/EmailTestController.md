# EmailTestController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/email/email-test.controller.ts)

## POST /api/parameters/testar-email

Testar envio de e-mail com os parametros SMTP atuais

Handler: `testEmail` (linha 16).

```ts
@ApiTags('parameters')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@Post('testar-email')
@Permissions('parameters:editar')
@ApiOperation({ summary: 'Testar envio de e-mail com os parametros SMTP atuais' })
@ApiOkResponse({ schema: { example: { ok: true } } })
testEmail(@Body() dto: TestEmailDto)
```
