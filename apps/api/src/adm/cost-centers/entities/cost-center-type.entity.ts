import { ApiProperty } from "@nestjs/swagger";

type CostCenterTypeItem = {
    costCenterId?: number | null;
    storeId?: number | null;
    percentage?: number | null;
    participation?: boolean | null;
}

type CostCenterType = {
    id: number;
    description: string;
    id_costcentertype_vr: number;
    codcencus_sankhya?: number | null;
    useParticipationStore: boolean;
    useParticipationCostCenter: boolean;
    verified?: boolean | null;
    costCenterTypeItems: CostCenterTypeItem[];
}

export class CostCenterTypeItemEntity implements CostCenterTypeItem {
    @ApiProperty({ type: 'integer' })
    id: number;
    @ApiProperty({ type: 'integer' })
    costCenterTypeId: number;
    @ApiProperty({ type: 'integer', nullable: true })
    costCenterId?: number | null;
    @ApiProperty({ type: 'integer', nullable: true })
    storeId?: number | null;
    @ApiProperty({ type: Number, nullable: true })
    percentage?: number | null;
    @ApiProperty({ type: Boolean, nullable: true })
    participation?: boolean | null;
}

export class CostCenterTypeRecordEntity {
    @ApiProperty({ type: 'integer' })
    id: number;

    @ApiProperty()
    description: string;

    @ApiProperty({ type: 'integer' })
    id_costcentertype_vr: number;

    @ApiProperty({ type: 'integer', nullable: true })
    codcencus_sankhya?: number | null;

    @ApiProperty({ type: Boolean, nullable: true })
    activeStatus: boolean | null;

    @ApiProperty()
    useParticipationStore: boolean;

    @ApiProperty()
    useParticipationCostCenter: boolean;

    @ApiProperty({ type: Boolean })
    verified?: boolean | null;
}

export class CostCenterTypeEntity extends CostCenterTypeRecordEntity implements CostCenterType {
    @ApiProperty({ type: [CostCenterTypeItemEntity] })
    costCenterTypeItems: CostCenterTypeItemEntity[];
}
