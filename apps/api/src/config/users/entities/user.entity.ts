import { User } from "@prisma/client";
import { ApiProperty } from "@nestjs/swagger";
import { Exclude } from "class-transformer";

export class UserEntity implements User {
  constructor(partial: Partial<UserEntity>) {
    Object.assign(this, partial);
  }

  @ApiProperty()
  id: number;

  @ApiProperty({ format: 'uuid' })
  identitySubject: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  email: string;

  @Exclude()
  password: string;

  @ApiProperty()
  notifyCostCenterType: boolean;

  @ApiProperty()
  recebeNotificacaoAcoesAgendadas: boolean;

  @ApiProperty()
  activeStatus: boolean;

  @ApiProperty()
  mobileEnabled: boolean;

  @ApiProperty()
  credentialVersion: number;

  @ApiProperty()
  credentialUpdatedAt: Date;

  @ApiProperty({ type: 'integer', required: false, nullable: true })
  codigoUsuarioVrMaster: number | null;

  @ApiProperty()
  createdAt: Date;
}
