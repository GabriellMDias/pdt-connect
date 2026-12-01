import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Permissions } from 'src/auth/decorators/permissions.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { GetMonthlyResultConsolidationsQueryDto } from './dto/get-monthly-result-consolidations.query.dto';
import { ReverseMonthlyResultConsolidationDto } from './dto/reverse-monthly-result-consolidation.dto';
import { MonthlyResultConsolidationsService } from './monthly-result-consolidations.service';
import { DailyResultConfigErrorEntity } from '../daily-result-config/entities/daily-result-line-config.entity';
import {
  MonthlyResultConsolidationReversalEntity,
  MonthlyResultConsolidationStatusEntity,
} from '../daily-result-consolidation/daily-result-consolidation.contract';

@Controller('dre/monthly-result-consolidations')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
export class MonthlyResultConsolidationsController {
  constructor(private readonly service: MonthlyResultConsolidationsService) {}

  @Get()
  @Permissions('dre:consultar')
  @ApiOperation({ summary: 'Consultar situação mensal das lojas' })
  @ApiOkResponse({ type: [MonthlyResultConsolidationStatusEntity] })
  findStatuses(
    @Query(new ValidationPipe({ transform: true }))
    dto: GetMonthlyResultConsolidationsQueryDto,
  ) {
    return this.service.findStatuses(dto);
  }

  @Post('reverse')
  @HttpCode(200)
  @Permissions('dre:consolidar')
  @ApiBody({ type: ReverseMonthlyResultConsolidationDto })
  @ApiOperation({
    summary: 'Estornar a situação da consolidação mensal',
    description: 'Preserva os valores mensais e registra o responsável pelo estorno.',
  })
  @ApiOkResponse({ type: MonthlyResultConsolidationReversalEntity })
  reverse(
    @Body(new ValidationPipe({ transform: true }))
    dto: ReverseMonthlyResultConsolidationDto,
    @Req() req: any,
  ) {
    const userId = Number(req.user?.id ?? req.user?.userId);
    return this.service.reverse(
      dto,
      Number.isFinite(userId) ? userId : null,
    );
  }
}
