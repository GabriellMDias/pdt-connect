import { Controller, Get, Param, Query, UseGuards, ValidationPipe } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Permissions } from 'src/auth/decorators/permissions.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { GetRecBrutaDetailsQueryDto } from './dto/get-rec-bruta-details.query.dto';
import { ResultLinesService } from './result-lines.service';
import { DailyResultConfigErrorEntity } from '../daily-result-config/entities/daily-result-line-config.entity';
import { ResultLineDetailsEntity } from './result-lines.contract';

@Controller('dre/result-lines')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
export class ResultLinesController {
  constructor(private readonly service: ResultLinesService) {}

  @Get('recBruta/details')
  @Permissions('dre:consultar')
  @ApiOperation({
    summary: 'Consultar detalhes da receita bruta',
    description: 'Rota fixa compatível com o caminho parametrizado para recBruta.',
  })
  @ApiOkResponse({ type: ResultLineDetailsEntity })
  getRecBrutaDetails(
    @Query(new ValidationPipe({ transform: true }))
    dto: GetRecBrutaDetailsQueryDto,
  ) {
    return this.service.getRecBrutaDetails(dto);
  }

  @Get(':lineId/details')
  @Permissions('dre:consultar')
  @ApiOperation({
    summary: 'Consultar detalhes contábeis ou operacionais de uma linha',
    description: 'Seleciona a fonte por loja e competência, com detalhe contábil para as linhas de despesa suportadas.',
  })
  @ApiParam({ name: 'lineId', type: String, example: 'recCom' })
  @ApiOkResponse({ type: ResultLineDetailsEntity })
  getLineDetails(
    @Param('lineId') lineId: string,
    @Query(new ValidationPipe({ transform: true }))
    dto: GetRecBrutaDetailsQueryDto,
  ) {
    return this.service.getLineDetails(lineId, dto);
  }
}
