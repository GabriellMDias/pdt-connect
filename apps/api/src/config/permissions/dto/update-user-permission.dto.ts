import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  ArrayUnique, IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Max, Min,
} from "class-validator";

export class UpdateUserPermissionDto {
  @ApiProperty({
    type: "array",
    items: { type: "string", pattern: "\\S" },
    uniqueItems: true,
    description: "Códigos ativos distintos. Uma lista vazia não altera concessões.",
  })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/\S/, { each: true })
  permissionsCode: string[];

  @ApiProperty({ description: "Use true para conceder e false para revogar." })
  @IsBoolean()
  enable: boolean;

  @ApiPropertyOptional({
    type: "integer", minimum: 1, maximum: 2147483647, nullable: true,
    description: "Omitido ou null indica escopo global. Para uma loja, informe o ID positivo. A API também aceita uma string de dígitos decimais.",
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(2147483647)
  storeId?: number | null;
}
