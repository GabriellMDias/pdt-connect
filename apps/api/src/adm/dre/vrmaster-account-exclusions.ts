import { BadRequestException } from '@nestjs/common';

/** Shared by configuration, consolidation and accounting detail queries. */
export function readVrExcludedAccountIds(sourceConfig: unknown): number[] {
  const value = (sourceConfig as Record<string, unknown> | null)
    ?.vrExcludedAccountIds;
  if (value === undefined) return [];

  if (
    !Array.isArray(value) ||
    value.some(
      (id) =>
        typeof id !== 'number' ||
        !Number.isInteger(id) ||
        id <= 0 ||
        id > 2147483647,
    )
  ) {
    throw new BadRequestException(
      'sourceConfig.vrExcludedAccountIds deve ser uma lista de codigos inteiros positivos de contas contabeis do VRMaster.',
    );
  }

  return [...new Set(value as number[])].sort((a, b) => a - b);
}
