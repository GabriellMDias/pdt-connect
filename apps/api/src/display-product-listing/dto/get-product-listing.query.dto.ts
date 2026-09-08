import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsOptional } from "class-validator";

function parseBoolean(value: unknown) {
  if (value === true || value === "true" || value === "1") return true;
  if (value === false || value === "false" || value === "0") return false;
  return value;
}

export class GetProductListingQueryDto {
  @ApiPropertyOptional({
    default: true,
    description:
      "Defina como false para obter somente o resumo sem carregar produtos do VRMaster",
  })
  @IsOptional()
  @Transform(({ value }) => parseBoolean(value))
  @IsBoolean()
  includeProducts: boolean = true;
}
