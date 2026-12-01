# OkrCompradoresController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/okr-compradores/okr-compradores.controller.ts)

## GET /api/okr-compradores/resumo

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `resumo` (linha 13).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Get("resumo")
@Permissions("okr-compradores:consultar")
resumo(@Query("storeId") storeId: string | string[], @Query("initialDate") initialDate: string, @Query("finalDate") finalDate: string, @Query("buyerId") buyerId: string | undefined, @Query("periodType") periodType: "WEEKLY" | "MONTHLY" | undefined, @Req() req: any)
```

## GET /api/okr-compradores/compradores

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `compradores` (linha 21).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Get("compradores")
@Permissions("okr-compradores:consultar")
compradores(@Req() req: any)
```

## GET /api/okr-compradores/mercadologicos

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `mercadologicos` (linha 27).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Get("mercadologicos")
@Permissions("okr-compradores:consultar")
mercadologicos(@Req() req: any)
```

## POST /api/okr-compradores/metas

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `salvarMeta` (linha 33).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Post("metas")
@Permissions("okr-compradores:editar-metas")
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
salvarMeta(@Body() dto: UpsertOkrTargetDto, @Req() req: any)
```

## GET /api/okr-compradores/metas

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `metas` (linha 40).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Get("metas")
@Permissions("okr-compradores:consultar")
metas(@Query("referenceDate") referenceDate: string, @Req() req: any)
```

## GET /api/okr-compradores/estoque

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `estoque` (linha 46).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Get("estoque")
@Permissions("okr-compradores:consultar")
estoque(@Query("storeId") storeId: string | string[], @Query("type") type: string, @Query("referenceDate") referenceDate: string, @Query("days") days: string | undefined, @Query("buyerId") buyerId: string | undefined, @Req() req: any)
```

## GET /api/okr-compradores/estoque/cobertura

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `cobertura` (linha 53).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Get("estoque/cobertura")
@Permissions("okr-compradores:consultar")
cobertura(@Query("storeId") storeId: string | string[], @Query("referenceDate") referenceDate: string, @Query("buyerId") buyerId: string | undefined, @Req() req: any)
```

## GET /api/okr-compradores/estoque/cobertura/detalhe

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `coberturaDetalhe` (linha 60).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Get("estoque/cobertura/detalhe")
@Permissions("okr-compradores:consultar")
coberturaDetalhe(@Query("storeId") storeId: string | string[], @Query("referenceDate") referenceDate: string, @Query("band") band: string, @Query("level") level: string, @Query("drillStoreId") drillStoreId: string | undefined, @Query("mercadologicoId") mercadologicoId: string | undefined, @Query("buyerId") buyerId: string | undefined, @Req() req: any)
```

## GET /api/okr-compradores/estoque/detalhe

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `estoqueDetalhe` (linha 67).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Get("estoque/detalhe")
@Permissions("okr-compradores:consultar")
estoqueDetalhe(@Query("storeId") storeId: string | string[], @Query("type") type: string, @Query("referenceDate") referenceDate: string, @Query("days") days: string | undefined, @Query("level") level: string, @Query("drillStoreId") drillStoreId: string | undefined, @Query("mercadologicoId") mercadologicoId: string | undefined, @Query("buyerId") buyerId: string | undefined, @Req() req: any)
```

## GET /api/okr-compradores/detalhe

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `detalhe` (linha 74).

```ts
@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Get("detalhe")
@Permissions("okr-compradores:consultar")
detalhe(@Query("storeId") storeId: string | string[], @Query("initialDate") initialDate: string, @Query("finalDate") finalDate: string, @Query("mercadologico1") mercadologico1: string, @Query("mercadologico2") mercadologico2: string | undefined, @Query("buyerId") buyerId: string | undefined, @Req() req: any)
```
