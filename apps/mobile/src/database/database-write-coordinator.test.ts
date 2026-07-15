import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseWriteCoordinator } from './database-write-coordinator';

test('serializa escritas concorrentes na ordem de chegada', async () => {
  const coordinator = new DatabaseWriteCoordinator();
  const events: string[] = [];
  let releaseFirst!: () => void;
  let markFirstStarted!: () => void;
  const firstGate = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  const firstStarted = new Promise<void>((resolve) => {
    markFirstStarted = resolve;
  });

  const first = coordinator.runExclusive(async () => {
    events.push('first:start');
    markFirstStarted();
    await firstGate;
    events.push('first:end');
  });
  const second = coordinator.runExclusive(async () => {
    events.push('second:start');
    events.push('second:end');
  });

  await firstStarted;
  assert.deepEqual(events, ['first:start']);
  releaseFirst();
  await Promise.all([first, second]);
  assert.deepEqual(events, [
    'first:start',
    'first:end',
    'second:start',
    'second:end',
  ]);
});

test('libera a fila mesmo quando uma escrita falha', async () => {
  const coordinator = new DatabaseWriteCoordinator();
  await assert.rejects(
    coordinator.runExclusive(async () => {
      throw new Error('rollback');
    }),
    /rollback/,
  );
  const result = await coordinator.runExclusive(async () => 'ok');
  assert.equal(result, 'ok');
});
