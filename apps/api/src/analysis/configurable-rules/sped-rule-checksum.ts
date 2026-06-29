import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';

export function buildSpedRuleChecksum(
  definition: unknown,
  resultDefinition: unknown,
) {
  return createHash('sha256')
    .update(stableStringify({ definition, resultDefinition }))
    .digest('hex');
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(normalizeJsonValue(value));
}

export function toPrismaJson(value: unknown): Prisma.InputJsonValue {
  return normalizeJsonValue(value) as Prisma.InputJsonValue;
}

export function normalizeJsonValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null) return null;
  if (Array.isArray(value)) return value.map((item) => normalizeJsonValue(item));

  if (typeof value === 'object') {
    const objectValue = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};

    for (const key of Object.keys(objectValue).sort()) {
      normalized[key] = normalizeJsonValue(objectValue[key]);
    }

    return normalized;
  }

  return value;
}
