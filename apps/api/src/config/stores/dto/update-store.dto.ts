import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CreateStoreDto } from './create-store.dto';

export class UpdateStoreDto extends PartialType(CreateStoreDto) {
    @ApiPropertyOptional({ type: String, nullable: true })
    declare description?: string;

    @ApiPropertyOptional({ type: String, nullable: true, maxLength: 50 })
    declare storeName?: string;

    @ApiPropertyOptional({ type: Boolean, nullable: true })
    declare activeStatus?: boolean;
}
