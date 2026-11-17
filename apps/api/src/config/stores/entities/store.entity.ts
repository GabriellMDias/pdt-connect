import { Store } from "@prisma/client";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class StoreEntity implements Store  {
    @ApiProperty({ type: 'integer' })
    id: number;

    @ApiProperty({ type: String, nullable: true })
    description: string | null;

    @ApiProperty({ type: String, nullable: true })
    storeName: string | null;

    @ApiProperty()
    cnpj: string;

    @ApiProperty({ type: Boolean, nullable: true })
    activeStatus: boolean | null;
}

export class StoreErrorEntity {
    @ApiProperty({ type: 'integer' })
    statusCode: number;

    @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] })
    message: string | string[];

    @ApiPropertyOptional()
    error?: string;
}
