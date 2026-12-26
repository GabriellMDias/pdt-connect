import { ApiPropertyOptional, OmitType, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsInt, Max, Min, ValidateIf } from "class-validator";
import { CostCenterTypeItemDto, CreateCostCenterTypeDto } from "./create-cost-center-type.dto";

export class UpdateCostCenterTypeDto extends PartialType(OmitType(CreateCostCenterTypeDto, ['id_costcentertype_vr'])) {
    @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 2147483647,
        description: 'Novo vínculo local. Para trocar o ID, omita descrição, situação e a substituição dos itens.' })
    @ValidateIf((_, value) => value !== undefined)
    @Transform(({ value }) => typeof value === 'string' ? Number(value) : value)
    @IsInt()
    @Min(1)
    @Max(2147483647)
    id_costcentertype_vr?: number;

    @ApiPropertyOptional({ type: 'integer',
        description: 'ID VR lido ao abrir a edição. Uma divergência gera 409 sem alterar o cadastro.' })
    @ValidateIf((_, value) => value !== undefined)
    @IsInt()
    expectedVrTypeId?: number;

    @ApiPropertyOptional({ type: [CostCenterTypeItemDto], nullable: true, minItems: 1,
        description: 'Substitui os itens quando informado; null preserva os itens existentes.' })
    declare costCenterTypeItems?: CostCenterTypeItemDto[];
}
