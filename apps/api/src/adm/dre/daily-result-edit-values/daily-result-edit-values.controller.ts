import {
  Body,
  Controller,
  Get,
  Put,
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
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Permissions } from 'src/auth/decorators/permissions.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { DailyResultEditValuesService } from './daily-result-edit-values.service';
import { GetDailyResultEditValuesQueryDto } from './dto/get-daily-result-edit-values.query.dto';
import { UpdateDailyResultEditValuesDto } from './dto/update-daily-result-edit-values.dto';
import { DailyResultConfigErrorEntity } from '../daily-result-config/entities/daily-result-line-config.entity';
import { DailyResultEditableValuesEntity, DailyResultEditReceiptEntity } from './daily-result-edit-values.contract';

@Controller('dre/daily-result-edit-values')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
export class DailyResultEditValuesController {
  constructor(private readonly service: DailyResultEditValuesService) {}

  @Get()
  @Permissions('dre:consultar')
  @ApiOperation({ summary: 'Consultar valores mensais editáveis por loja e competência' })
  @ApiQuery({ name: 'month', schema: { type: 'string', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$', example: '2026-05' } })
  @ApiQuery({ name: 'storeId', schema: { type: 'integer', minimum: 0, example: 1 } })
  @ApiOkResponse({ type: DailyResultEditableValuesEntity })
  findEditableValues(
    @Query(new ValidationPipe({ transform: true }))
    dto: GetDailyResultEditValuesQueryDto,
  ) {
    return this.service.findEditableValues(dto);
  }

  @Put()
  @Permissions('dre:consolidar')
  @ApiOperation({
    summary: 'Salvar ajustes manuais e registrar auditoria do resultado mensal',
    description: 'Grava os valores e a trilha de alterações na mesma transação.',
  })
  @ApiBody({ type: UpdateDailyResultEditValuesDto })
  @ApiOkResponse({ type: DailyResultEditReceiptEntity })
  updateEditableValues(
    @Body(new ValidationPipe({ transform: true }))
    dto: UpdateDailyResultEditValuesDto,
    @Req() req: any,
  ) {
    const userId = Number(req.user?.id ?? req.user?.userId);
    return this.service.updateEditableValues(
      dto,
      Number.isFinite(userId) ? userId : null,
    );
  }
}
