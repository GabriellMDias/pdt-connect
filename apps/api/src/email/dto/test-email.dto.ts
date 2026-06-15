import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty } from 'class-validator';

export class TestEmailDto {
  @ApiProperty({ example: 'destinatario@empresa.com.br' })
  @IsEmail({}, { message: 'E-mail de destino invalido' })
  @IsNotEmpty({ message: 'E-mail de destino e obrigatorio' })
  to!: string;
}
