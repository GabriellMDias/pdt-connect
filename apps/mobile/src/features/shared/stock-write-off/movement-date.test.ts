import assert from 'node:assert/strict';
import test from 'node:test';
import { currentWriteOffMovementDate, formatWriteOffDateInput, parseWriteOffDate } from './movement-date';

test('preserva a data civil do lançamento e rejeita dias inexistentes', () => {
  assert.equal(formatWriteOffDateInput('04-02-2026'), '04/02/2026');
  assert.equal(parseWriteOffDate('04/02/2026'), '2026-02-04');
  assert.equal(parseWriteOffDate('29/02/2028'), '2028-02-29');
  assert.equal(parseWriteOffDate('29/02/2026'), null);
  assert.equal(parseWriteOffDate('31/04/2026'), null);
});

test('a data automática acompanha a virada do dia em São Paulo', () => {
  assert.equal(currentWriteOffMovementDate(new Date('2026-11-12T02:59:59Z')), '2026-11-11');
  assert.equal(currentWriteOffMovementDate(new Date('2026-11-12T03:00:00Z')), '2026-11-12');
});
