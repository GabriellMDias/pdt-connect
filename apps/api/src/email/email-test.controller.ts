import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permissions } from 'src/auth/decorators/permissions.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { EmailService } from './email.service';
import { TestEmailDto } from './dto/test-email.dto';

@ApiTags('parameters')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
export class EmailTestController {
  constructor(private readonly emailService: EmailService) {}

  @Post('testar-email')
  @Permissions('parameters:editar')
  @ApiOperation({ summary: 'Testar envio de e-mail com os parametros SMTP atuais' })
  @ApiOkResponse({ schema: { example: { ok: true } } })
  async testEmail(@Body() dto: TestEmailDto) {
    await this.emailService.sendTestMail(dto.to);
    return { ok: true };
  }
}
