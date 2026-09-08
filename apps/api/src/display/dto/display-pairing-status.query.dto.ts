import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsUUID } from "class-validator";

export class DisplayPairingStatusQueryDto {
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsUUID()
  @ApiProperty({ format: "uuid" })
  deviceIdentifier: string;
}
