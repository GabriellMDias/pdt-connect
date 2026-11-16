import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsArray, IsBoolean, IsNumber, IsOptional, IsPositive, IsString, Min, ValidateNested } from "class-validator";

export class CostCenterTypeItemDto {
    @ApiProperty()
    @IsNumber()
    @IsPositive()
    @Type(() => Number)
    costCenterId?: number | null;

    @ApiProperty()
    @IsNumber()
    @IsPositive()
    @Type(() => Number)
    storeId?: number | null;

    @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0 })
    @IsOptional()
    @IsNumber()
    @Min(0)
    @Type(() => Number)
    percentage?: number | null;

    @ApiPropertyOptional({ type: Boolean, nullable: true })
    @IsOptional()
    @IsBoolean()
    @Type(() => Boolean)
    participation?: boolean | null;
}
export class CreateCostCenterTypeDto {
    @ApiProperty()
    @IsString()
    @Type(() => String)
    description: string;

    @ApiPropertyOptional({ type: Number, nullable: true })
    @IsOptional()
    @IsNumber()
    @IsPositive()
    @Type(() => Number)
    id_costcentertype_vr?: number;

    @ApiPropertyOptional({ type: Number, nullable: true })
    @IsOptional()
    @IsNumber()
    @IsPositive()
    @Type(() => Number)
    codcencus_sankhya?: number | null;

    @ApiProperty()
    @IsBoolean()
    @Type(() => Boolean)
    useParticipationStore: boolean;

    @ApiProperty()
    @IsBoolean()
    @Type(() => Boolean)
    useParticipationCostCenter: boolean;

    @ApiProperty()
    @IsBoolean()
    @Type(() => Boolean)
    verified?: boolean | null;

    @ApiPropertyOptional({ type: Boolean, nullable: true })
    @IsOptional()
    @IsBoolean()
    @Type(() => Boolean)
    activeStatus?: boolean | null;

    @ApiProperty({
        type: [CostCenterTypeItemDto], minItems: 1,
        description: 'Itens totalmente por percentual, com soma arredondada em 100, ou totalmente por participação.',
    })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CostCenterTypeItemDto)
    costCenterTypeItems: CostCenterTypeItemDto[];
}
