import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsString, Length, Matches } from "class-validator";

export class LookupDisplayPairingDto {
  @Transform(({ value }) =>
    typeof value === "string"
      ? value.toUpperCase().replace(/[\s-]/g, "")
      : value,
  )
  @IsString()
  @Length(6, 6)
  @Matches(/^[A-HJ-NP-Z2-9]{6}$/, {
    message: "O codigo de vinculacao deve possuir seis caracteres validos.",
  })
  @ApiProperty({
    example: "ABC-234",
    description: "Seis caracteres após remover espaços e hífens e converter para maiúsculas.",
  })
  code: string;
}
