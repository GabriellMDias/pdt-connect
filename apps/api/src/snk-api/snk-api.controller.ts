import { Body, Controller, Get, Post } from '@nestjs/common';
import { SnkApiService } from './snk-api.service';
import { ExecuteQueryDto } from './dto/execute-query.dto';
import {
  ApiBadRequestResponse, ApiCreatedResponse, ApiInternalServerErrorResponse,
  ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { snkQueryErrorSchema, snkQueryResponseSchema } from './snk-query.schema';

@Controller('snk-api')
@ApiTags('snk-api')
export class SnkApiController {
  constructor(private readonly snkApiService: SnkApiService) {}

  @Post('execute-query')
  @ApiOperation({
    summary: 'Executar SQL no Sankhya e retornar linhas e objetos convertidos',
    description: 'A API atual aceita chamadas sem JWT. Encaminha o SQL ao provedor com as credenciais globais da integração.',
  })
  @ApiCreatedResponse({ schema: snkQueryResponseSchema })
  @ApiBadRequestResponse({ schema: snkQueryErrorSchema })
  @ApiUnauthorizedResponse({ schema: snkQueryErrorSchema, description: 'Login da integração recusado pelo Sankhya.' })
  @ApiNotFoundResponse({ schema: snkQueryErrorSchema, description: 'Definição ou valor de parâmetro ausente.' })
  @ApiInternalServerErrorResponse({ schema: snkQueryErrorSchema })
  executeQuery(@Body() dto: ExecuteQueryDto) {
    return this.snkApiService.executeQuery(dto.sql);
  }
}
