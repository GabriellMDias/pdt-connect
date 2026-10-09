import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UpsertOkrTargetDto } from './upsert-okr-target.dto';

describe('OKR target HTTP validation', () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true });
  const metadata = { type: 'body' as const, metatype: UpsertOkrTargetDto };
  const target = { mercadologico1: 10, referenceDate: '2026-10-04', marginOnSale: 25 };

  it.each(['WEEKLY', 'MONTHLY'])('accepts %s through the HTTP pipe', async (periodType) => {
    await expect(pipe.transform({ ...target, periodType }, metadata)).resolves.toMatchObject({ ...target, periodType });
  });

  it.each(['DAILY', '', null])('rejects invalid period %s', async (periodType) => {
    await expect(pipe.transform({ ...target, periodType }, metadata)).rejects.toBeInstanceOf(BadRequestException);
  });
});
