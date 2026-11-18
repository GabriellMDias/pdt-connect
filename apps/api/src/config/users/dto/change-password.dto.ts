import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ minLength: 1, writeOnly: true, description: 'Senha atual, sem trim; comparada ao hash do próprio usuário.' })
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @ApiProperty({ minLength: 6, writeOnly: true, description: 'Nova senha com pelo menos seis caracteres. O contrato atual permite repetição da senha e não remove espaços.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  newPassword: string;

  @ApiProperty({ minLength: 6, writeOnly: true, description: 'Deve ser exatamente igual à nova senha; divergência retorna 400.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  confirmNewPassword: string;
}
