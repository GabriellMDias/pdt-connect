# AppController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/app.controller.ts)

## GET /api/health/live

Verificar resposta do processo da API

Handler: `live` (linha 21).

```ts
@Controller('health')
@ApiTags('health')
@Get('live')
@HealthProbe()
@Header('Cache-Control', 'no-store')
@ApiOperation({ summary: 'Verificar resposta do processo da API' })
@ApiOkResponse({ schema: probeSchema(ok.status) })
live()
```

## GET /api/health/ready

Verificar acesso da API ao PostgreSQL principal

Handler: `ready` (linha 30).

```ts
@Controller('health')
@ApiTags('health')
@Get('ready')
@HealthProbe()
@Header('Cache-Control', 'no-store')
@ApiOperation({ summary: 'Verificar acesso da API ao PostgreSQL principal' })
@ApiOkResponse({ schema: probeSchema(ok.status) })
@ApiServiceUnavailableResponse({ schema: probeSchema(unavailable.status) })
ready(@Res({ passthrough: true }) response: Response)
```
