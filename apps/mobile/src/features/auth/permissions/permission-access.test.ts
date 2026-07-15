import assert from 'node:assert/strict';
import test from 'node:test';
import { hasLocalPermission } from './permission-access';

const base = {
  userId: 2,
  permissionCode: 'ruptura:atualizar-prateleira',
};

test('administrador possui acesso irrestrito', () => {
  assert.equal(hasLocalPermission({ ...base, userId: 0, scopes: [] }), true);
});

test('permissao global funciona sem loja', () => {
  assert.equal(
    hasLocalPermission({
      ...base,
      scopes: [{
        userId: 2,
        permissionCode: base.permissionCode,
        permissionGroupPath: null,
        useStorePermission: true,
        globalAccess: true,
        storeId: null,
        syncedAt: '',
        updatedAt: '',
      }],
    }),
    true,
  );
});

test('permissao por loja nao vaza para outra loja', () => {
  const scopes = [{
    userId: 2,
    permissionCode: base.permissionCode,
    permissionGroupPath: null,
    useStorePermission: true,
    globalAccess: false,
    storeId: 1,
    syncedAt: '',
    updatedAt: '',
  }];
  assert.equal(hasLocalPermission({ ...base, scopes, storeId: 1 }), true);
  assert.equal(hasLocalPermission({ ...base, scopes, storeId: 2 }), false);
});
