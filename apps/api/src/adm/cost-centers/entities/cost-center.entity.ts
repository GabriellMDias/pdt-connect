import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { CostCenter } from "@prisma/client";


export class CostCenterEntity implements CostCenter {
    @ApiProperty({ type: 'integer' })
    id: number;
    
    @ApiProperty()
    description: string;

    @ApiProperty({ type: Boolean, nullable: true })
    activeStatus: boolean | null;
}

export class CostCenterErrorEntity {
    @ApiProperty({ type: 'integer' })
    statusCode: number;

    @ApiProperty({
        oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    })
    message: string | string[];

    @ApiPropertyOptional()
    error?: string;
}
