# UsersController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/users/users.controller.ts)

## POST /api/users

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 20).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('users')
@ApiTags('users')
@Post()
@Permissions('users:incluir')
@ApiCreatedResponse({type: UserEntity})
create(@Body() createUserDto: CreateUserDto)
```

## GET /api/users

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findAll` (linha 27).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('users')
@ApiTags('users')
@Get()
@PermissionsAny('users:consultar', 'permissions:consultar', 'permissions:editar')
@ApiOkResponse({type: UserEntity, isArray: true})
findAll()
```

## GET /api/users/vrmaster

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findVrMasterUsers` (linha 35).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('users')
@ApiTags('users')
@Get('vrmaster')
@PermissionsAny('users:consultar', 'permissions:consultar', 'permissions:editar')
@ApiOkResponse({ type: VrMasterUserEntity, isArray: true })
findVrMasterUsers()
```

## GET /api/users/mobile-sync

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findUsersForMobileSync` (linha 43).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('users')
@ApiTags('users')
@Get('mobile-sync')
@ApiOkResponse({ type: MobileSyncUsersPayloadEntity })
findUsersForMobileSync()
```

## GET /api/users/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findOne` (linha 49).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('users')
@ApiTags('users')
@Get(':id')
@PermissionsAny('users:consultar', 'permissions:consultar', 'permissions:editar')
@ApiOkResponse({type: UserEntity})
findOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/users/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 60).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('users')
@ApiTags('users')
@Patch(':id')
@Permissions('users:editar')
@ApiCreatedResponse({type: UserEntity})
update(@Param('id', ParseIntPipe) id: number, @Body() updateUserDto: UpdateUserDto)
```

## DELETE /api/users/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 67).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('users')
@ApiTags('users')
@Delete(':id')
@Permissions('users:excluir')
@ApiOkResponse({type: UserEntity})
remove(@Param('id', ParseIntPipe) id: number)
```
