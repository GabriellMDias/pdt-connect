# IntegrationController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/auth/integrations/integration.controller.ts)

## GET /api/auth/integrations/request

Valida o consumidor e o callback antes de exibir o login PDT

Handler: `request` (linha 47).

```ts
@Controller("auth/integrations")
@ApiTags("integration-identity")
@Get("request")
@ApiOkResponse({ type: IntegrationRequestEntity })
@Header("Cache-Control", "no-store")
@ApiOperation({
    summary: "Valida o consumidor e o callback antes de exibir o login PDT",
  })
request(@Query() dto: IntegrationAuthorizationDto)
```

## POST /api/auth/integrations/authorize

Autoriza um código de uso único após login no PDT

Handler: `authorize` (linha 57).

```ts
@Controller("auth/integrations")
@ApiTags("integration-identity")
@Post("authorize")
@ApiOkResponse({ type: IntegrationCallbackEntity })
@HttpCode(200)
@Header("Cache-Control", "no-store")
@UseGuards(IntegrationUserGuard)
@ApiBearerAuth()
@ApiOperation({
    summary: "Autoriza um código de uso único após login no PDT",
  })
authorize(@Req() req: IntegrationRequest, @Body() dto: IntegrationAuthorizationDto)
```

## POST /api/auth/integrations/token

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `exchange` (linha 73).

```ts
@Controller("auth/integrations")
@ApiTags("integration-identity")
@Post("token")
@ApiOkResponse({ type: IntegrationTokenEntity })
@HttpCode(200)
@Header("Cache-Control", "no-store")
@UseGuards(IntegrationClientGuard)
@ApiHeader({ name: "X-PDT-Client-Id", required: true })
@ApiHeader({ name: "X-PDT-Client-Secret", required: true })
exchange(@Req() req: IntegrationRequest, @Body() dto: IntegrationTokenDto)
```

## GET /api/auth/integrations/identity

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `identity` (linha 84).

```ts
@Controller("auth/integrations")
@ApiTags("integration-identity")
@Get("identity")
@ApiOkResponse({ type: IntegrationIdentityEntity })
@Header("Cache-Control", "no-store")
@UseGuards(IntegrationClientGuard)
@ApiHeader({ name: "X-PDT-Client-Id", required: true })
@ApiHeader({ name: "X-PDT-Client-Secret", required: true })
@ApiBearerAuth()
identity(@Req() req: IntegrationRequest, @Headers("authorization") authorization?: string)
```

## POST /api/auth/integrations/revoke

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `revoke` (linha 98).

```ts
@Controller("auth/integrations")
@ApiTags("integration-identity")
@Post("revoke")
@ApiOkResponse({ type: IntegrationRevocationEntity })
@HttpCode(200)
@Header("Cache-Control", "no-store")
@UseGuards(IntegrationClientGuard)
@ApiHeader({ name: "X-PDT-Client-Id", required: true })
@ApiHeader({ name: "X-PDT-Client-Secret", required: true })
@ApiBearerAuth()
revoke(@Req() req: IntegrationRequest, @Headers("authorization") authorization?: string)
```
