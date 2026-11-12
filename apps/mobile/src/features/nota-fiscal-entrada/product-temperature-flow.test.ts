import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const featureDirectory = dirname(fileURLToPath(import.meta.url));
const srcDirectory = resolve(featureDirectory, '../..');

function readSource(relativePath: string): string {
  return readFileSync(resolve(srcDirectory, relativePath), 'utf8');
}

test('temperatura máxima percorre o catálogo existente até o produto local', () => {
  const remoteTypes = readSource('features/mobile-sync/types.ts');
  const syncSource = readSource(
    'features/shared/products/services/product-catalog-sync.ts',
  );
  const repositorySource = readSource(
    'database/repositories/catalog-product-write.operations.ts',
  );
  const localMapperSource = readSource(
    'features/shared/products/data/product-catalog-db.ts',
  );

  assert.match(remoteTypes, /temperature\?: number \| null/);
  assert.match(syncSource, /temperature: item\.temperature \?\? null/);
  assert.match(repositorySource, /temperature = excluded\.temperature/);
  assert.match(repositorySource, /product\.temperature \?\? null/);
  assert.match(localMapperSource, /temperature: row\.temperature/);
});

test('coleta valida o limite armazenado no produto local antes de salvar', () => {
  const collectionSource = readSource(
    'features/nota-fiscal-entrada/components/nota-fiscal-entrada-collect-screen.tsx',
  );

  assert.match(
    collectionSource,
    /validateIncomingInvoiceTemperatureLimit\(/,
  );
  assert.match(collectionSource, /selectedProduct\.temperature \?\? null/);
});
