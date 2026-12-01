import type { OpenAPIObject } from '@nestjs/swagger';

type Schema = NonNullable<NonNullable<OpenAPIObject['components']>['schemas']>[string];

export const snkQueryResponseSchema: Schema = {
  type: 'object',
  required: ['meta', 'rows', 'objects'],
  additionalProperties: false,
  properties: {
    meta: {
      type: 'array',
      description: 'Metadados da origem, ordenados por order durante a conversão.',
      items: {
        type: 'object',
        required: ['name', 'order', 'userType'],
        properties: {
          name: { type: 'string' },
          order: { type: 'number' },
          userType: { type: 'string', description: 'S, I, F, D, T e H têm conversão própria. Outros tipos preservam o valor.' },
          description: { type: 'string', nullable: true },
        },
        additionalProperties: true,
      },
    },
    rows: {
      type: 'array',
      description: 'Matriz original retornada pelo provedor.',
      items: { type: 'array', items: {} },
    },
    objects: {
      type: 'array',
      description: 'Objetos com nomes de coluna e valores convertidos. O conteúdo depende da consulta.',
      items: { type: 'object', additionalProperties: true },
    },
    timeQuery: { type: 'string', nullable: true },
    timeResultSet: { type: 'string', nullable: true },
  },
};

export const snkQueryErrorSchema: Schema = {
  type: 'object',
  required: ['statusCode', 'message'],
  properties: {
    statusCode: { type: 'integer' },
    message: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
    error: { type: 'string' },
  },
};
