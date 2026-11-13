import { Controller, Get, Header, HttpStatus, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AppService } from './app.service';
import { HealthProbe } from './backup/backup-coordination.module';

const ok = { status: 'ok' } as const;
const unavailable = { status: 'unavailable' } as const;
const probeSchema = (status: 'ok' | 'unavailable') => ({
  type: 'object',
  properties: { status: { type: 'string', enum: [status] } },
  required: ['status'],
  additionalProperties: false,
});

@Controller('health')
@ApiTags('health')
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('live')
  @HealthProbe()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Verificar resposta do processo da API' })
  @ApiOkResponse({ schema: probeSchema(ok.status) })
  live() {
    return ok;
  }

  @Get('ready')
  @HealthProbe()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Verificar acesso da API ao PostgreSQL principal' })
  @ApiOkResponse({ schema: probeSchema(ok.status) })
  @ApiServiceUnavailableResponse({ schema: probeSchema(unavailable.status) })
  async ready(@Res({ passthrough: true }) response: Response) {
    if (await this.appService.isReady()) return ok;
    response.status(HttpStatus.SERVICE_UNAVAILABLE);
    return unavailable;
  }
}
