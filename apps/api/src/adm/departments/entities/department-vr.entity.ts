import { ApiProperty } from "@nestjs/swagger";

export interface DepartmentVr {
    id: number
    costCenterId: number
    description: string
    departmentVrId1: number
    departmentVrId2: number
    level: number
}

export class DepartmentVrEntity implements DepartmentVr {
    @ApiProperty({ type: 'integer' })
    id: number;
    
    @ApiProperty({ type: 'integer' })
    costCenterId: number;

    @ApiProperty()
    description: string;

    @ApiProperty({ type: 'integer' })
    departmentVrId1: number;

    @ApiProperty({ type: 'integer' })
    departmentVrId2: number;

    @ApiProperty({ type: 'integer' })
    level: number;
}
