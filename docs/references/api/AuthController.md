# AuthController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/auth/auth.controller.ts)

## POST /api/auth/login

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `login` (linha 13).

```ts
@Controller('auth')
@ApiTags('auth')
@Post('login')
@ApiOkResponse({ type: AuthEntity })
login(@Body() { login, email, password }: LoginDto)
```

## GET /api/auth/validate

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `validateToken` (linha 19).

```ts
@Controller('auth')
@ApiTags('auth')
@Get('validate')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
validateToken()
```
