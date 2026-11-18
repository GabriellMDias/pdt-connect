import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ParameterScope, ParameterType } from '@prisma/client';

// JSON parameters accept every JSON value, including arrays and null.
class ParameterValueEntity {
  @ApiProperty()
  code: string;

  @ApiProperty({ enum: ParameterType })
  type: ParameterType;

  @ApiProperty({ enum: ParameterScope })
  scope: ParameterScope;

  @ApiProperty({
    description: 'STRING/DECIMAL retornam string; INT retorna número; BOOL retorna "true"/"false" como string; JSON admite qualquer valor JSON. Segredos reconhecidos retornam máscara ou string vazia.',
    oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }, { type: 'object', additionalProperties: true }, { type: 'array', items: {} }, { type: 'string', nullable: true, enum: [null] }],
  })
  value: unknown;
}

export class ParameterEffectiveEntity extends ParameterValueEntity {
  @ApiProperty({ type: String, enum: ['GLOBAL', 'STORE'] })
  source: string;
}

export class ParameterListEntity extends ParameterValueEntity {
  @ApiProperty()
  description: string;

  @ApiProperty({ type: String, nullable: true })
  group: string | null;

  @ApiProperty({ type: String, nullable: true })
  groupName: string | null;

  @ApiProperty({ oneOf: [{ type: 'string', enum: ['GLOBAL', 'STORE'] }, { type: 'string', nullable: true, enum: [null] }],
    description: 'Null quando não há valor global ou override aplicável; nesse caso value também é null.' })
  source: string | null;
}

export class ParameterErrorEntity {
  @ApiProperty({ type: 'integer' })
  statusCode: number;

  @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] })
  message: string | string[];

  @ApiPropertyOptional()
  error?: string;
}
