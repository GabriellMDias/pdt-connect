import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ParameterScope, ParameterType } from '@prisma/client';

const valueErrors = ['parameter_invalid_json', 'parameter_invalid_integer'];

// JSON parameters accept every JSON value, including arrays and null.
class ParameterValueEntity {
  @ApiProperty()
  code: string;

  @ApiProperty({ enum: ParameterType })
  type: ParameterType;

  @ApiProperty({ enum: ParameterScope })
  scope: ParameterScope;

  @ApiProperty({
    description: 'STRING e DECIMAL retornam texto. INT retorna inteiro entre -9007199254740991 e 9007199254740991. BOOL retorna "true" ou "false" como string. JSON admite qualquer valor JSON. Segredos configurados retornam ******** ou string vazia se o texto armazenado estiver vazio.',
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

  @ApiPropertyOptional({ enum: valueErrors, description: 'Presente apenas se a origem indicada contiver JSON inválido ou INT fora do contrato. Ausente para o literal JSON null.' })
  valueError?: string;
}

export class ParameterErrorEntity {
  @ApiProperty({ type: 'integer' })
  statusCode: number;

  @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] })
  message: string | string[];

  @ApiPropertyOptional()
  error?: string;
}

export class ParameterNotFoundEntity extends ParameterErrorEntity {
  @ApiPropertyOptional({ enum: ['parameter_value_not_set'], description: 'A definição existe, mas não possui valor efetivo neste escopo.' })
  code?: string;
}

export class ParameterInvalidValueEntity extends ParameterErrorEntity {
  @ApiProperty({ enum: valueErrors })
  code: string;

  @ApiProperty({ type: String, enum: ['GLOBAL', 'STORE'] })
  source: string;
}
