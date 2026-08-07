import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const featureDirectory = dirname(fileURLToPath(import.meta.url));
const mobileDirectory = resolve(featureDirectory, '../../..');

test('Menu Nota Fiscal abre a lista da Conferência NF Entrada e registra o fluxo completo', () => {
  const navigationSource = readFileSync(
    resolve(featureDirectory, '../home/home-navigation.tsx'),
    'utf8',
  );
  const stackSource = readFileSync(
    resolve(mobileDirectory, 'app/_layout.tsx'),
    'utf8',
  );

  assert.match(navigationSource, /label:\s*["']Nota Fiscal["']/);
  assert.match(navigationSource, /label:\s*["']Conferência NF Entrada["']/);
  assert.match(navigationSource, /href:\s*["']\/entrada["']/);
  for (const route of [
    'entrada',
    'entrada-items',
    'entrada-coleta',
    'entrada-scan',
  ]) {
    assert.match(stackSource, new RegExp(`name=["']${route}["']`));
    assert.equal(existsSync(resolve(mobileDirectory, `app/${route}.tsx`)), true);
  }
});

test('listas da NF Entrada mantêm exclusão por swipe ligada à persistência local', () => {
  const conferenceListSource = readFileSync(
    resolve(featureDirectory, 'components/nota-fiscal-entrada-screen.tsx'),
    'utf8',
  );
  const itemListSource = readFileSync(
    resolve(featureDirectory, 'components/nota-fiscal-entrada-item-list-item.tsx'),
    'utf8',
  );
  const itemsScreenSource = readFileSync(
    resolve(featureDirectory, 'components/nota-fiscal-entrada-items-screen.tsx'),
    'utf8',
  );

  assert.match(conferenceListSource, /<SwipeDeleteCard/);
  assert.match(conferenceListSource, /deleteLocalNotaFiscalEntradaConference/);
  assert.match(itemListSource, /<SwipeDeleteCard/);
  assert.match(itemsScreenSource, /deleteLocalNotaFiscalEntradaItem/);
});

test('coleta mantém Temperatura ao lado de Quantidade Caixa e Peso Caixa', () => {
  const collectionSource = readFileSync(
    resolve(
      featureDirectory,
      'components/nota-fiscal-entrada-collect-screen.tsx',
    ),
    'utf8',
  );
  const boxQuantityIndex = collectionSource.indexOf('label="Quantidade Caixa"');
  const boxWeightIndex = collectionSource.indexOf('label="Peso Caixa"');
  const temperatureIndex = collectionSource.indexOf('label="Temperatura (°C)"');
  const rowStart = collectionSource.lastIndexOf(
    '<View style={styles.metricsRow}>',
    boxQuantityIndex,
  );
  const rowEnd = collectionSource.indexOf('</View>', temperatureIndex);
  const boxMetricsRow = collectionSource.slice(rowStart, rowEnd);

  assert.ok(rowStart >= 0 && rowEnd > rowStart);
  assert.ok(boxQuantityIndex < boxWeightIndex);
  assert.ok(boxWeightIndex < temperatureIndex);
  assert.match(boxMetricsRow, /label="Quantidade Caixa"/);
  assert.match(boxMetricsRow, /label="Peso Caixa"/);
  assert.match(boxMetricsRow, /label="Temperatura \(°C\)"/);
  assert.doesNotMatch(collectionSource, /metricsColumn/);
});

test('Validades usa botão compacto e mantém cada registro em uma linha', () => {
  const validitiesSource = readFileSync(
    resolve(
      featureDirectory,
      'components/nota-fiscal-entrada-validities-section.tsx',
    ),
    'utf8',
  );

  assert.match(validitiesSource, /accessibilityLabel="Adicionar validade"/);
  assert.doesNotMatch(validitiesSource, /label="Adicionar"/);
  assert.match(validitiesSource, /name="plus"/);
  assert.match(validitiesSource, /style=\{styles\.row\}/);
  assert.match(validitiesSource, /styles\.dateField/);
  assert.match(validitiesSource, /styles\.quantityField/);
  assert.match(validitiesSource, /accessibilityLabel=\{`Remover validade/);
  assert.doesNotMatch(validitiesSource, /flexWrap/);
  assert.doesNotMatch(validitiesSource, /flexBasis/);
});

test('Data de validade mantém digitação manual e abre o calendário pelo ícone', () => {
  const validitiesSource = readFileSync(
    resolve(
      featureDirectory,
      'components/nota-fiscal-entrada-validities-section.tsx',
    ),
    'utf8',
  );

  assert.match(validitiesSource, /accessibilityLabel=\{`Abrir calendário/);
  assert.match(validitiesSource, /name="calendar"/);
  assert.match(validitiesSource, /DateTimePickerAndroid\.open/);
  assert.match(validitiesSource, /<DateTimePicker/);
  assert.match(validitiesSource, /placeholder="DD\/MM\/AAAA"/);
  assert.match(validitiesSource, /onChangeText=\{\(value\)/);
  assert.match(
    validitiesSource,
    /normalizeIncomingInvoiceExpirationDateInput\(value\)/,
  );
  assert.match(
    validitiesSource,
    /formatIncomingInvoiceExpirationDatePickerValue\(date\)/,
  );
});

test('Validades recebem o total coletado e completam o restante ao focar', () => {
  const collectionSource = readFileSync(
    resolve(
      featureDirectory,
      'components/nota-fiscal-entrada-collect-screen.tsx',
    ),
    'utf8',
  );
  const validitiesSource = readFileSync(
    resolve(
      featureDirectory,
      'components/nota-fiscal-entrada-validities-section.tsx',
    ),
    'utf8',
  );

  assert.match(
    collectionSource,
    /totalCollected=\{totalCalculation\.total\}/,
  );
  assert.match(validitiesSource, /onFocus=\{\(\) => \{/);
  assert.match(
    validitiesSource,
    /getIncomingInvoiceRemainingValidityQuantity/,
  );
  assert.match(validitiesSource, /validityBalance\.message/);
});
