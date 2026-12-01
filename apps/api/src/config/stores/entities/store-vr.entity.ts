import { ApiProperty } from "@nestjs/swagger";

export interface StoreVr {
    id: number,
    description: string | null,
    cnpj: number | string
}

export class StoreVrEntity implements StoreVr  {
    @ApiProperty({ type: 'integer' })
    id: number;

    @ApiProperty({ type: String, nullable: true })
    description: string | null;

    @ApiProperty({ oneOf: [{ type: 'number' }, { type: 'string' }] })
    cnpj: number | string;
}
