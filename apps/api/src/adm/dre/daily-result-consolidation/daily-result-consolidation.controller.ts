import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { Permissions } from 'src/auth/decorators/permissions.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { DailyResultConsolidationService } from './daily-result-consolidation.service';
import { DailyResultConsolidationConfirmDto } from './dto/daily-result-consolidation-confirm.dto';
import { DailyResultConsolidationDryRunDto } from './dto/daily-result-consolidation-dry-run.dto';
import { DailyResultConfigErrorEntity } from '../daily-result-config/entities/daily-result-line-config.entity';
import {
  DailyResultConsolidationPreviewEntity,
  DailyResultConsolidationReceiptEntity,
  FiscalConsolidationErrorEntity,
} from './daily-result-consolidation.contract';

@Controller('dre/consolidation')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@ApiExtraModels(DailyResultConfigErrorEntity, FiscalConsolidationErrorEntity)
@ApiBadRequestResponse({
  schema: {
    oneOf: [
      { $ref: getSchemaPath(DailyResultConfigErrorEntity) },
      { $ref: getSchemaPath(FiscalConsolidationErrorEntity) },
    ],
  },
})
export class DailyResultConsolidationController {
  constructor(private readonly service: DailyResultConsolidationService) {}

  @Post('dry-run')
  @Permissions('dre:consolidar')
  @ApiBody({ type: DailyResultConsolidationDryRunDto })
  @ApiOperation({ summary: 'Simular consolidação mensal do Resultado Diário' })
  @ApiCreatedResponse({ type: DailyResultConsolidationPreviewEntity })
  dryRun(
    @Body(new ValidationPipe({ transform: true }))
    dto: DailyResultConsolidationDryRunDto,
  ) {
    return this.service.dryRun(dto);
  }

  @Post('confirm')
  @HttpCode(200)
  @Permissions('dre:consolidar')
  @ApiBody({ type: DailyResultConsolidationConfirmDto })
  @ApiOperation({
    summary: 'Recalcular e confirmar consolidação mensal',
    description: 'Grava valores mensais e situação explícita na mesma transação.',
  })
  @ApiOkResponse({ type: DailyResultConsolidationReceiptEntity })
  confirm(
    @Body(new ValidationPipe({ transform: true }))
    dto: DailyResultConsolidationConfirmDto,
    @Req() req: any,
  ) {
    const userId = Number(req.user?.id ?? req.user?.userId);
    return this.service.confirm(
      dto,
      Number.isFinite(userId) && userId > 0 ? userId : null,
    );
  }
}
