import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsUUID } from "class-validator";

export class InitiateDisplayPairingDto {
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsUUID()
  @ApiProperty({
    format: "uuid",
    description: "Identificador persistente e unico da instalacao do Display.",
  })
  deviceIdentifier: string;
}
