import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsArray, IsBoolean, IsInt, IsNotEmpty, IsOptional, Min } from "class-validator";

export class CreateUserPermissionDto {

    @ApiProperty({ type: [String], description: 'Códigos ativos, sem repetição. O array vazio não altera concessões.' })
    @IsArray()
    @IsNotEmpty()
    permissionsCode: string[]

    @ApiProperty()
    @IsBoolean()
    @IsNotEmpty()
    enable: boolean

    @ApiPropertyOptional({ type: 'integer', minimum: 1, nullable: true, description: 'Omitido ou null => global; inteiro positivo => por loja. Não valida useStorePermission.' })
    @IsOptional() @Type(() => Number) @IsInt() @Min(1)
    storeId?: number; // ausência => global
}
