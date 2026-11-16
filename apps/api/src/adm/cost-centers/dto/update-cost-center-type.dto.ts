import { ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { CostCenterTypeItemDto, CreateCostCenterTypeDto } from "./create-cost-center-type.dto";

export class UpdateCostCenterTypeDto extends PartialType(CreateCostCenterTypeDto) {
    @ApiPropertyOptional({ type: [CostCenterTypeItemDto], nullable: true, minItems: 1,
        description: 'Substitui os itens quando informado; null preserva os itens existentes.' })
    declare costCenterTypeItems?: CostCenterTypeItemDto[];
}
