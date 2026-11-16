import { ApiProperty } from "@nestjs/swagger"

export interface CostCenterSnk {
    CODCENCUS: number
    DESCRCENCUS: string
}

export class CostCenterSnkEntity implements CostCenterSnk {
    @ApiProperty({ type: 'integer' })
    CODCENCUS: number

    @ApiProperty()
    DESCRCENCUS: string
}
