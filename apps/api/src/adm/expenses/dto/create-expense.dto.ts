import { ApiProperty } from "@nestjs/swagger";
import {
  IsString,
  IsNumber,
  IsPositive,
  IsDateString,
  ValidateNested,
  IsArray,
  IsBoolean
} from "class-validator";
import { Type } from "class-transformer";

export class ApportionmentDto {
  @ApiProperty()
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  costCenterId: number;

  @ApiProperty()
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  storeId: number;

  @ApiProperty()
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  percentage: number;

  @ApiProperty()
  @IsBoolean()
  useParticipation: boolean;
}

export class CreateExpenseDto {
  @ApiProperty()
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  storeId: number;

  @ApiProperty({ example: "2026-01-15T00:00:00.000Z", description: 'ISO 8601. Uma data sem horário passa no DTO, mas o Prisma atual exige datetime na persistência.' })
  @IsDateString()
  date: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  value: number;

  @ApiProperty()
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  expenseTypeId: number;

  @ApiProperty({ type: [ApportionmentDto], description: 'Array exigido pelo DTO. O serviço o encaminha diretamente ao Prisma, que recusa apportionments com 500; não há gravação coordenada dos rateios.' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApportionmentDto)
  apportionments: ApportionmentDto[];
}
