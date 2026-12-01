import { ApiProperty } from "@nestjs/swagger";
import {
    IsBoolean,
    IsString,
    MaxLength,
    IsNumber,
    IsPositive
} from 'class-validator'

export class CreateStoreDto {
    @IsNumber()
    @IsPositive()
    @ApiProperty({ minimum: 0, exclusiveMinimum: true, description: 'Número positivo. A persistência utiliza um inteiro.' })
    id: number;

    @IsString()
    @ApiProperty({ description: 'Descrição preservada como enviada, incluindo espaços ou texto vazio.' })
    description: string;

    @ApiProperty({ maxLength: 50 })
    @MaxLength(50)
    storeName: string;

    @ApiProperty({ description: 'Texto único no PDT. A validação atual não exige formato de CNPJ.' })
    @IsString()
    cnpj: string;

    @IsBoolean()
    @ApiProperty()
    activeStatus: boolean;
}
