# AccountController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/users/account.controller.ts)

## GET /api/account/me

Consultar o perfil da própria identidade autenticada

Handler: `me` (linha 32).

```ts
@Controller('account')
@ApiTags('account')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@Get('me')
@ApiOperation({ summary: 'Consultar o perfil da própria identidade autenticada', description: 'Requer JWT de usuário ativo e vinculado ao VRMaster, sem permissão administrativa adicional. Usa o ID resolvido pelo guard, ignora IDs na query e serializa UserEntity sem password.' })
@ApiOkResponse({ type: UserEntity })
me(@Req() req: any)
```

## PATCH /api/account/password

Trocar a senha do próprio usuário com conferência da atual

Handler: `changePassword` (linha 43).

```ts
@Controller('account')
@ApiTags('account')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@Patch('password')
@ApiOperation({ summary: 'Trocar a senha do próprio usuário com conferência da atual', description: 'Confere confirmação e senha atual, grava hash bcrypt, incrementa credentialVersion e atualiza credentialUpdatedAt. Não troca a senha de outro usuário e não invalida o JWT comum já emitido. Não há trim ou política adicional além dos validators do DTO.' })
@ApiOkResponse({ type: AccountPasswordEntity })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
changePassword(@Req() req: any, @Body() dto: ChangePasswordDto)
```
