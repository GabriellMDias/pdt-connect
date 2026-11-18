import { ApiProperty } from '@nestjs/swagger';

export class AccountPasswordEntity {
  @ApiProperty({ description: 'Mensagem de confirmação; a resposta não contém senha, hash ou novo token.' })
  message: string;
}
