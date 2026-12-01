# IaMnsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/ia-mns/ia-mns.controller.ts)

## GET /api/ia-mns/host

Configuração da tela IA-MNS dentro do PDT Connect

Handler: `host` (linha 15).

```ts
@ApiTags("ia-mns")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("ia-mns")
@Get("host")
@Permissions("ia-mns:acessar")
@Header("Cache-Control", "no-store")
@ApiOperation({ summary: "Configuração da tela IA-MNS dentro do PDT Connect" })
host()
```
