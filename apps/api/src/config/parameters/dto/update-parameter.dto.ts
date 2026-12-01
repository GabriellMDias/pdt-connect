import { IsInt, IsNotEmpty, IsOptional, IsString, ValidateIf } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateParameterDto {
    @ApiProperty({ type: String, minLength: 1, description: 'Valor textual obrigatório; o serviço normaliza pelo tipo da definição. Para manter um segredo reconhecido já existente, envie a máscara de oito asteriscos.' })
    @IsString()
    @IsNotEmpty()
    value!: string; // serviço faz parse conforme o tipo do parâmetro

    @ApiPropertyOptional({ type: 'integer', nullable: true, description: 'Ausente ou null representa GLOBAL; inteiro representa STORE. O DTO não exige ID positivo nem converte strings numéricas.' })
    @IsOptional()
    @ValidateIf((o) => o.storeId !== undefined)
    @IsInt()
    storeId?: number;
}
