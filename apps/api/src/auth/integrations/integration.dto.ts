import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsString, Length, Matches } from "class-validator";

export class IntegrationAuthorizationDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{1,64}$/)
  client_id: string;

  @ApiProperty()
  @IsString()
  @Length(1, 2048)
  redirect_uri: string;

  @ApiProperty({
    description: "Valor aleatório vinculado à sessão do consumidor",
  })
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{32,256}$/)
  state: string;

  @ApiProperty({ description: "BASE64URL(SHA256(code_verifier))" })
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{43}$/)
  code_challenge: string;

  @ApiProperty({ enum: ["S256"] })
  @IsIn(["S256"])
  code_challenge_method: string;
}

export class IntegrationTokenDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{43}$/)
  code: string;

  @ApiProperty()
  @IsString()
  @Length(1, 2048)
  redirect_uri: string;

  @ApiProperty()
  @IsString()
  @Matches(/^[a-zA-Z0-9._~-]{43,128}$/)
  code_verifier: string;
}
