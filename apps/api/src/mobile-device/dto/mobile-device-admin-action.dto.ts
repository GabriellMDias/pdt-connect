import { Transform, Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

const REASON_CONTROL_CHARACTERS = /^[^\u0000-\u001F\u007F]+$/;

export function trimText(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

export class MobileDeviceAdminActionDto {
  @ApiProperty({
    minLength: 3,
    maxLength: 300,
    example: "Aparelho recolhido para manutenção.",
  })
  @Transform(({ value }) => trimText(value))
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  @Matches(REASON_CONTROL_CHARACTERS, {
    message: "reason não pode conter caracteres de controle.",
  })
  reason!: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  expectedAuthorizationRevision?: number;
}

/**
 * O endpoint de revogação antecede a área administrativa e aceitava body
 * vazio. A justificativa permanece opcional apenas nesse contrato legado; a
 * nova interface sempre a exige e o service registra uma razão explícita.
 */
export class RevokeMobileDeviceDto {
  @ApiPropertyOptional({
    minLength: 3,
    maxLength: 300,
    description:
      "Obrigatória na interface administrativa; opcional para compatibilidade com o consumidor legado.",
  })
  @IsOptional()
  @Transform(({ value }) => trimText(value))
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  @Matches(REASON_CONTROL_CHARACTERS, {
    message: "reason não pode conter caracteres de controle.",
  })
  reason?: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  expectedAuthorizationRevision?: number;
}

export class AuthorizeMobileDeviceDto extends MobileDeviceAdminActionDto {
  @ApiProperty({ enum: ["REVOKED", "BLOCKED"] })
  @IsIn(["REVOKED", "BLOCKED"])
  expectedStatus!: "REVOKED" | "BLOCKED";
}
