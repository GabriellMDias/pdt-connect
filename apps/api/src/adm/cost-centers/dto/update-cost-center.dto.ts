import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CreateCostCenterDto } from './create-cost-center.dto';

export class UpdateCostCenterDto extends PartialType(CreateCostCenterDto) {
    @ApiPropertyOptional({ type: Boolean, nullable: true })
    declare activeStatus?: boolean;
}
