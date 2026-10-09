import { BadRequestException, Body, Controller, Get, Post, Query, Req, UseGuards, UsePipes, ValidationPipe } from "@nestjs/common";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { OkrCompradoresService } from "./okr-compradores.service";
import { UpsertOkrTargetDto } from "./dto/upsert-okr-target.dto";

@Controller("okr-compradores")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OkrCompradoresController {
  constructor(private readonly service: OkrCompradoresService) {}

  @Get("resumo")
  @Permissions("okr-compradores:consultar")
  resumo(@Query("storeId") storeId: string | string[], @Query("initialDate") initialDate: string, @Query("finalDate") finalDate: string, @Query("buyerId") buyerId: string | undefined, @Query("periodType") periodType: "WEEKLY" | "MONTHLY" | undefined, @Req() req: any) {
    const stores = (Array.isArray(storeId) ? storeId : [storeId]).map(Number).filter(Number.isInteger);
    const buyer = this.parseBuyerId(buyerId);
    return this.service.resumo(Number(req.user?.id ?? req.user?.userId ?? 0), stores, initialDate, finalDate, buyer, periodType ?? "MONTHLY");
  }

  @Get("compradores")
  @Permissions("okr-compradores:consultar")
  compradores(@Req() req: any) {
    return this.service.listarCompradores(Number(req.user?.id ?? req.user?.userId ?? 0));
  }

  @Get("mercadologicos")
  @Permissions("okr-compradores:consultar")
  mercadologicos(@Req() req: any) {
    return this.service.listarMercadologicos(Number(req.user?.id ?? req.user?.userId ?? 0));
  }

  @Post("metas")
  @Permissions("okr-compradores:editar-metas")
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  salvarMeta(@Body() dto: UpsertOkrTargetDto, @Req() req: any) {
    return this.service.salvarMeta(Number(req.user?.id ?? req.user?.userId ?? 0), dto);
  }

  @Get("metas")
  @Permissions("okr-compradores:consultar")
  metas(@Query("referenceDate") referenceDate: string, @Req() req: any) {
    return this.service.listarMetas(referenceDate, Number(req.user?.id ?? req.user?.userId ?? 0));
  }

  @Get("estoque")
  @Permissions("okr-compradores:consultar")
  estoque(@Query("storeId") storeId: string | string[], @Query("type") type: string, @Query("referenceDate") referenceDate: string, @Query("days") days: string | undefined, @Query("buyerId") buyerId: string | undefined, @Req() req: any) {
    const stores = (Array.isArray(storeId) ? storeId : [storeId]).map(Number).filter(Number.isInteger);
    return this.service.estoque(Number(req.user?.id ?? req.user?.userId ?? 0), stores, type, referenceDate, Number(days ?? 30), this.parseBuyerId(buyerId));
  }

  @Get("estoque/cobertura")
  @Permissions("okr-compradores:consultar")
  cobertura(@Query("storeId") storeId: string | string[], @Query("referenceDate") referenceDate: string, @Query("buyerId") buyerId: string | undefined, @Req() req: any) {
    const stores = (Array.isArray(storeId) ? storeId : [storeId]).map(Number).filter(Number.isInteger);
    return this.service.coberturaEstoque(Number(req.user?.id ?? req.user?.userId ?? 0), stores, referenceDate, this.parseBuyerId(buyerId));
  }

  @Get("estoque/cobertura/detalhe")
  @Permissions("okr-compradores:consultar")
  coberturaDetalhe(@Query("storeId") storeId: string | string[], @Query("referenceDate") referenceDate: string, @Query("band") band: string, @Query("level") level: string, @Query("drillStoreId") drillStoreId: string | undefined, @Query("mercadologicoId") mercadologicoId: string | undefined, @Query("buyerId") buyerId: string | undefined, @Req() req: any) {
    const stores = (Array.isArray(storeId) ? storeId : [storeId]).map(Number).filter(Number.isInteger);
    return this.service.coberturaDetalhe(Number(req.user?.id ?? req.user?.userId ?? 0), stores, referenceDate, band, level, drillStoreId == null ? null : Number(drillStoreId), mercadologicoId == null ? null : Number(mercadologicoId), this.parseBuyerId(buyerId));
  }

  @Get("estoque/detalhe")
  @Permissions("okr-compradores:consultar")
  estoqueDetalhe(@Query("storeId") storeId: string | string[], @Query("type") type: string, @Query("referenceDate") referenceDate: string, @Query("days") days: string | undefined, @Query("level") level: string, @Query("drillStoreId") drillStoreId: string | undefined, @Query("mercadologicoId") mercadologicoId: string | undefined, @Query("buyerId") buyerId: string | undefined, @Req() req: any) {
    const stores = (Array.isArray(storeId) ? storeId : [storeId]).map(Number).filter(Number.isInteger);
    return this.service.estoqueDetalhe(Number(req.user?.id ?? req.user?.userId ?? 0), stores, type, referenceDate, Number(days ?? 30), level, drillStoreId == null ? null : Number(drillStoreId), mercadologicoId == null ? null : Number(mercadologicoId), this.parseBuyerId(buyerId));
  }

  @Get("detalhe")
  @Permissions("okr-compradores:consultar")
  detalhe(@Query("storeId") storeId: string | string[], @Query("initialDate") initialDate: string, @Query("finalDate") finalDate: string, @Query("mercadologico1") mercadologico1: string, @Query("mercadologico2") mercadologico2: string | undefined, @Query("buyerId") buyerId: string | undefined, @Req() req: any) {
    const stores = (Array.isArray(storeId) ? storeId : [storeId]).map(Number).filter(Number.isInteger);
    const buyer = this.parseBuyerId(buyerId);
    return this.service.detalhe(Number(req.user?.id ?? req.user?.userId ?? 0), stores, initialDate, finalDate, Number(mercadologico1), mercadologico2 == null ? null : Number(mercadologico2), buyer);
  }
  private parseBuyerId(value: string | undefined): number | null {
    if (value == null || value === "") return null;
    if (!/^[0-9]+$/.test(value) || ![8].includes(Number(value))) {
      throw new BadRequestException("Comprador sem vinculo configurado no OKR.");
    }
    return Number(value);
  }
}
