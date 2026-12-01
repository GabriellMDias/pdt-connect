import { ApiProperty } from "@nestjs/swagger";

export interface CostCenterTypeVr {
    id_costcentertype_vr: number,
    description: string,
    activeStatus: boolean,
    costCenterId: number,
    storeId: number | null,
    percentage: number | null
}

export interface CostCenterTypeVrGrouped {
    id_costcentertype_vr: number,
    description: string,
    activeStatus: boolean,
    items: CostCenterTypeVrItem[]
}

export interface CostCenterTypeVrItem {
    costCenterId: number,
    storeId: number | null,
    percentage: number | null
}

export class CostCenterTypeVrItemEntity implements CostCenterTypeVrItem {
    @ApiProperty({ type: 'integer' })
    costCenterId: number;

    @ApiProperty({ type: 'integer', nullable: true })
    storeId: number | null;

    @ApiProperty({ type: Number, nullable: true })
    percentage: number | null;
}

export class CostCenterTypeVrGroupedEntity implements CostCenterTypeVrGrouped {
    @ApiProperty({ type: 'integer' })
    id_costcentertype_vr: number;

    @ApiProperty()
    description: string;

    @ApiProperty()
    activeStatus: boolean;

    @ApiProperty({ type: [CostCenterTypeVrItemEntity] })
    items: CostCenterTypeVrItemEntity[];
}
