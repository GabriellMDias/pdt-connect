import type { ApiPropertyOptions } from '@nestjs/swagger';

// The existing DTO does not restrict data to an object; Prisma stores JSON values.
export const notificationDataSchema = {
  description: 'Valor JSON opcional; o DTO atual também aceita arrays e escalares.',
  oneOf: [
    { type: 'object', additionalProperties: true },
    { type: 'array', items: {} },
    { type: 'string' },
    { type: 'number' },
    { type: 'boolean' },
    { type: 'string', nullable: true, enum: [null] },
  ],
} satisfies ApiPropertyOptions;
