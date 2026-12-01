import { ApiProperty } from "@nestjs/swagger";
import {
    IsNumber,
    IsPositive,
    IsString
} from 'class-validator'

export class CreateDepartmentDto {
    @IsNumber()
    @ApiProperty({ description: 'ID de um centro de custo existente no PDT. Sem conversão declarada de strings.' })
    costCenterId: number

    @IsString()
    @ApiProperty({ description: 'Descrição preservada como enviada, incluindo espaços ou texto vazio.' })
    description: string

    @IsNumber()
    @ApiProperty({ description: 'Primeiro componente da hierarquia mercadológica.' })
    departmentVrId1: number
   
    @IsNumber()
    @ApiProperty({ description: 'Segundo componente da hierarquia mercadológica.' })
    departmentVrId2: number
    
    @IsNumber()
    @IsPositive()
    @ApiProperty({ minimum: 0, exclusiveMinimum: true, description: 'Número positivo. O cadastro manual admite níveis além dos importados do VRMaster.' })
    level: number
}
