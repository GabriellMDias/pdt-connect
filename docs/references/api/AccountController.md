# AccountController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/users/account.controller.ts)

## GET /api/account/me

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `me` (linha 24).

```ts
@Controller('account')
@ApiTags('account')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Get('me')
@ApiOkResponse({ type: UserEntity })
me(@Req() req: any)
```

## PATCH /api/account/password

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `changePassword` (linha 34).

```ts
@Controller('account')
@ApiTags('account')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Patch('password')
@ApiOkResponse()
changePassword(@Req() req: any, @Body() dto: ChangePasswordDto)
```
