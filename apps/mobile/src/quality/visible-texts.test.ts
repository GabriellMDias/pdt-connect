import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const projectRoot = path.resolve(__dirname, '../..');

function readProjectFile(relativePath: string): string {
  return fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
}

test('textos visíveis não usam termos conhecidos sem acentuação', () => {
  const result = spawnSync(
    process.execPath,
    [path.join(projectRoot, 'scripts/review-visible-texts.mjs')],
    { cwd: projectRoot, encoding: 'utf8' },
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('fluxos principais mantêm os textos críticos em Português Brasileiro', () => {
  assert.match(readProjectFile('src/features/auth/components/login-screen.tsx'), /Última sincronização/);
  assert.match(readProjectFile('src/features/settings/components/settings-screen.tsx'), /Digitação de quantidades/);
  assert.match(readProjectFile('src/features/settings/components/settings-screen.tsx'), /Transmissão automática/);
  assert.match(readProjectFile('src/features/settings/components/settings-screen.tsx'), /Nome do dispositivo/);
  assert.match(readProjectFile('src/features/settings/components/settings-screen.tsx'), /Usar modelo do aparelho/);
  assert.match(readProjectFile('src/features/sync/components/blocking-sync-modal.tsx'), /Cancelar sincronização/);
  assert.match(readProjectFile('src/features/transmission/components/blocking-transmission-modal.tsx'), /Cancelar transmissão/);
  assert.match(readProjectFile('src/components/ui/Select.tsx'), /Nenhuma opção disponível/);
  assert.match(readProjectFile('app.json'), /acesse a câmera para ler códigos de barras/);
  assert.match(
    readProjectFile('modules/pdt-sync-worker/android/src/main/java/expo/modules/pdtsyncworker/PdtSyncNotifications.kt'),
    /Operações em segundo plano/,
  );
});

test('textos de acessibilidade preservam acentos', () => {
  const scannerSource = readProjectFile(
    'src/features/shared/products/components/product-lookup-field.tsx',
  );
  assert.match(scannerSource, /accessibilityLabel="Ler código de barras"/);
});
