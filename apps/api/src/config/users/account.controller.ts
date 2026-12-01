import {
  Body,
  BadRequestException,
  Controller,
  Get,
  Patch,
  Req,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiInternalServerErrorResponse,
  ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { UsersService } from './users.service';
import { UserEntity } from './entities/user.entity';
import { ChangePasswordDto } from './dto/change-password.dto';
import { AccountPasswordEntity } from './entities/account-password.entity';
import { CostCenterErrorEntity } from 'src/adm/cost-centers/entities/cost-center.entity';

@Controller('account')
@ApiTags('account')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
export class AccountController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Consultar o perfil da própria identidade autenticada', description: 'Requer JWT de usuário ativo e vinculado ao VRMaster, sem permissão administrativa adicional. Usa o ID resolvido pelo guard, ignora IDs na query e serializa UserEntity sem password.' })
  @ApiOkResponse({ type: UserEntity })
  async me(@Req() req: any) {
    const user = await this.usersService.findOne(req.user.id);
    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }
    return new UserEntity(user);
  }

  @Patch('password')
  @ApiOperation({ summary: 'Trocar a senha do próprio usuário com conferência da atual', description: 'Confere confirmação e senha atual, grava hash bcrypt, incrementa credentialVersion e atualiza credentialUpdatedAt. Não troca a senha de outro usuário e não invalida o JWT comum já emitido. Não há trim ou política adicional além dos validators do DTO.' })
  @ApiOkResponse({ type: AccountPasswordEntity })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  async changePassword(@Req() req: any, @Body() dto: ChangePasswordDto) {
    if (dto.newPassword !== dto.confirmNewPassword) {
      throw new BadRequestException('A confirmação da senha não confere');
    }

    await this.usersService.changePassword(
      req.user.id,
      dto.currentPassword,
      dto.newPassword,
    );

    return { message: 'Senha alterada com sucesso' };
  }
}
