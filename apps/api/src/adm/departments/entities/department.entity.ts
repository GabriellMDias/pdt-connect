import { ApiProperty } from "@nestjs/swagger";
import { Department } from '@prisma/client'

export class DepartmentEntity implements Department {
    @ApiProperty({ type: 'integer' })
    id: number;

    @ApiProperty()
    description: string;

    @ApiProperty({ type: 'integer' })
    costCenterId: number;

    @ApiProperty({ type: 'integer' })
    departmentVrId1: number;

    @ApiProperty({ type: 'integer' })
    departmentVrId2: number;

    @ApiProperty({ type: 'integer' })
    level: number;
}
