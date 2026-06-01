import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Permissions } from 'src/auth/decorators/permissions.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { ConsumoService } from './consumo.service';
import { ListConsumptionProductsQueryDto } from './dto/list-consumption-products.query.dto';
import { ListConsumptionTypesQueryDto } from './dto/list-consumption-types.query.dto';
import { ListConsumptionsQueryDto } from './dto/list-consumptions.query.dto';
import { ReverseConsumptionsDto } from './dto/reverse-consumptions.dto';
import {
  STOCK_CONSUMPTION_REVERSE_PERMISSION,
  STOCK_CONSUMPTION_VIEW_PERMISSION,
} from './consumo.permissions';

@Controller('stock/consumption')
@ApiTags('stock-consumption')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
@ApiBearerAuth()
export class ConsumoController {
  constructor(private readonly consumoService: ConsumoService) {}

  @Get('types')
  @Permissions(STOCK_CONSUMPTION_VIEW_PERMISSION)
  @ApiOkResponse({ description: 'Tipos de consumo ativos do VRMaster.' })
  listTypes(@Query() dto: ListConsumptionTypesQueryDto) {
    return this.consumoService.listConsumptionTypes(dto);
  }

  @Get('products')
  @Permissions(STOCK_CONSUMPTION_VIEW_PERMISSION)
  @ApiOkResponse({ description: 'Produtos do VRMaster para lookup.' })
  listProducts(@Query() dto: ListConsumptionProductsQueryDto) {
    return this.consumoService.listConsumptionProducts(dto);
  }

  @Get()
  @Permissions(STOCK_CONSUMPTION_VIEW_PERMISSION)
  @ApiOkResponse({ description: 'Lancamentos de consumo estornaveis.' })
  listConsumptions(@Query() dto: ListConsumptionsQueryDto, @Req() req: any) {
    const userId = Number(req.user?.id ?? req.user?.userId ?? 0);
    return this.consumoService.listConsumptions(userId, dto);
  }

  @Post('reverse')
  @HttpCode(200)
  @Permissions(STOCK_CONSUMPTION_REVERSE_PERMISSION)
  @ApiBody({ type: ReverseConsumptionsDto })
  @ApiOkResponse({ description: 'Resultado do processamento parcial de estorno.' })
  reverse(@Body() dto: ReverseConsumptionsDto, @Req() req: any) {
    return this.consumoService.reverseConsumptions({
      userId: Number(req.user?.id ?? req.user?.userId ?? 0),
      codigoUsuarioVrMaster: Number(req.user?.codigoUsuarioVrMaster),
      consumptionIds: dto.consumptionIds,
    });
  }
}
