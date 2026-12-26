import { Expose, Transform } from "class-transformer";
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { assertStoreField, MAX_STORE_ID } from "./parameter-store";

export class UpdateParameterDto {
    @ApiProperty({ type: String, minLength: 1, description: 'Valor textual obrigatório. INT exige um inteiro exato entre -9007199254740991 e 9007199254740991. DECIMAL mantém o texto recebido. Para segredos, oito asteriscos preservam o valor existente no destino escolhido. A máscara não cria um valor nem copia o global para uma loja.' })
    @IsString()
    @IsNotEmpty()
    value!: string; // serviço faz parse conforme o tipo do parâmetro

    @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: MAX_STORE_ID, nullable: true, description: 'Omitido ou null seleciona GLOBAL. Para STORE, envie um número inteiro positivo no corpo.' })
    @Expose()
    @Transform(({ obj, value }) => {
      assertStoreField(obj);
      return value;
    }, { toClassOnly: true })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(MAX_STORE_ID)
    storeId?: number | null;
}
