const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { expensesOpenApi } = require('../scripts/expenses-openapi.cjs');
const { ExpensesController } = require('../src/adm/expenses/expenses.controller');
const { ExpensesService } = require('../src/adm/expenses/expenses.service');

test('expenses preserve authentication, routing, scalar CRUD and the current allocation failures', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [ExpensesController], providers: [ExpensesService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['operator', 'other', 'inactive']);
          for (const id of [0, 9101, 9102]) {
            await prisma.store.create({ data: { id, cnpj: 'synthetic-' + id,
              description: null, storeName: null, activeStatus: id === 9101 ? true : null } });
          }
          for (const id of [0, 7101, 7102]) {
            await prisma.expenseType.create({ data: { id, description: 'Synthetic type ' + id, isActived: id !== 7102 } });
          }
          await prisma.costCenter.create({ data: { id: 6101, description: 'Synthetic center' } });
          return result;
        },
      });
      try {
        const { prisma } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await expensesOpenApi());
        const root = '/api/expenses';
        const preRoot = root + '/pre-expenses';
        const item = root + '/{id}';
        const preItem = preRoot + '/{id}';
        const tokens = {};
        for (const role of ['operator', 'other']) {
          const response = await http.post('/api/auth/login').send({ email: system.users[role].email, password: system.password }).expect(201);
          tokens[role] = response.body.accessToken;
        }
        const call = async (method, route, { id, body, query, role = 'operator', status = 200 } = {}) => {
          const operation = http[method](route.replace('{id}', String(id)));
          if (role) operation.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) operation.send(body);
          if (query) operation.query(query);
          const response = await operation.expect(status);
          validate(method, route, response);
          return response.body;
        };
        const expenseInput = (overrides = {}) => ({ storeId: 9101, expenseTypeId: 7101,
          date: '2026-01-15T00:00:00.000Z', description: 'Synthetic expense', value: 100.25, apportionments: [], ...overrides });
        const preInput = (overrides = {}) => ({ storeId: 9101, expenseTypeId: 7101,
          description: 'Synthetic template', isActived: true, apportionments: [], ...overrides });
        const allocation = () => ({ costCenterId: 6101, storeId: 9101, percentage: 100, useParticipation: false });
        const snapshot = async () => ({
          expenses: await prisma.expense.findMany({ orderBy: { id: 'asc' } }),
          preExpenses: await prisma.preExpense.findMany({ orderBy: { id: 'asc' } }),
          allocations: await prisma.expenseApportionment.findMany({ orderBy: { id: 'asc' } }),
          preAllocations: await prisma.preExpenseApportionment.findMany({ orderBy: { id: 'asc' } }),
        });

        await t.test('all ten declared routes reject missing and invalid JWT before validation', async () => {
          const before = await snapshot();
          for (const [route, methods] of [[root, ['get', 'post']], [preRoot, ['get', 'post']],
            [item, ['get', 'patch', 'delete']], [preItem, ['get', 'patch', 'delete']]]) {
            for (const method of methods) {
              await call(method, route, { id: 'invalid', role: null, status: 401 });
              const response = await http[method](route.replace('{id}', 'invalid')).auth('synthetic-invalid-token', { type: 'bearer' }).expect(401);
              validate(method, route, response);
            }
          }
          await prisma.user.update({ where: { id: system.users.operator.id }, data: { activeStatus: false } });
          try { await call('get', root, { status: 401 }); }
          finally { await prisma.user.update({ where: { id: system.users.operator.id }, data: { activeStatus: true } }); }
          await http.post('/api/auth/login').send({ email: system.users.inactive.email, password: system.password }).expect(401);
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('the empty expense list works while the pre-expense list is intercepted by the ID route', async () => {
          assert.deepEqual(await call('get', root), []);
          const failed = await call('get', preRoot, { status: 400 });
          assert.match(failed.message, /numeric string/i);
          assert.deepEqual(await snapshot(), { expenses: [], preExpenses: [], allocations: [], preAllocations: [] });
        });

        await t.test('required scalar and nested DTO fields are checked before persistence', async () => {
          const before = await snapshot();
          for (const [route, make] of [[root, expenseInput], [preRoot, preInput]]) {
            for (const key of Object.keys(make())) {
              const body = make(); delete body[key];
              await call('post', route, { body, status: 400 });
            }
            for (const change of [{ storeId: 0 }, { expenseTypeId: -1 }, { description: 123 },
              { apportionments: {} }, { apportionments: null }, { apportionments: [{ ...allocation(), percentage: 0 }] },
              { apportionments: [{ ...allocation(), useParticipation: 'false' }] }, { apportionments: [{}] }]) {
              await call('post', route, { body: make(change), status: 400 });
            }
          }
          for (const change of [{ date: 'invalid' }, { value: 0 }, { value: -1 }]) {
            await call('post', root, { body: expenseInput(change), status: 400 });
          }
          await call('post', preRoot, { body: preInput({ isActived: 'true' }), status: 400 });
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('validated allocations fail direct Prisma creation without creating parents or children', async () => {
          const before = await snapshot();
          for (const [route, make] of [[root, expenseInput], [preRoot, preInput]]) {
            for (const apportionments of [[], [allocation()], [{ ...allocation(), costCenterId: '6101', storeId: '9101', percentage: '125' }]]) {
              const failed = await call('post', route, { body: make({ apportionments }), status: 500 });
              assert.equal(failed.message, 'Internal server error');
            }
          }
          assert.deepEqual(await snapshot(), before);
        });

        let expense, pre, expenseAllocation, preAllocation;
        await t.test('persisted rows expose scalar fields and only expense detail expands the nullable store', async () => {
          // Seed through Prisma because the current public creation DTO cannot reach persistence.
          expense = await prisma.expense.create({ data: { storeId: 9102, expenseTypeId: 7102,
            description: '  Synthetic historical expense  ', value: -10, date: new Date('2026-01-15T12:34:56Z') } });
          pre = await prisma.preExpense.create({ data: { storeId: 9102, expenseTypeId: 7102,
            description: '  Synthetic historical template  ', isActived: false } });
          expenseAllocation = await prisma.expenseApportionment.create({ data: {
            expenseId: expense.id, costCenterId: 6101, storeId: 9101, percentage: null, useParticipation: null,
          } });
          preAllocation = await prisma.preExpenseApportionment.create({ data: {
            preExpenseId: pre.id, costCenterId: 6101, storeId: 9101, percentage: 125, useParticipation: true,
          } });
          const jsonExpense = { ...expense, date: expense.date.toISOString() };
          assert.deepEqual(await call('get', root), [jsonExpense]);
          assert.deepEqual(await call('get', item, { id: expense.id }), { ...jsonExpense,
            store: { id: 9102, cnpj: 'synthetic-9102', description: null, storeName: null, activeStatus: null } });
          assert.deepEqual(await call('get', preItem, { id: pre.id }), pre);
          await call('get', preRoot, { status: 400 });
        });

        await t.test('active users without named grants retain global read and write access regardless of store filters', async () => {
          assert.equal(await prisma.userPermission.count(), 0);
          const rows = await call('get', root, { role: 'other', query: { storeId: 9101, from: '2099-01-01', page: 99 } });
          assert.equal(rows.length, 1); assert.equal(rows[0].storeId, 9102);
          assert.equal((await call('get', item, { role: 'other', id: expense.id })).id, expense.id);
          assert.equal((await call('get', preItem, { role: 'other', id: pre.id })).id, pre.id);
          assert.equal((await call('patch', item, { role: 'other', id: expense.id, body: { description: 'Changed by other user' } })).description, 'Changed by other user');
          assert.equal((await call('patch', preItem, { role: 'other', id: pre.id, body: { description: 'Changed template' } })).description, 'Changed template');
        });

        await t.test('partial scalar updates coerce numbers, preserve literal text and leave allocations unchanged', async () => {
          const before = await snapshot();
          const updated = await call('patch', item, { id: expense.id, body: { storeId: '9101.75', expenseTypeId: '7101.75',
            value: '12.345', description: '', date: '2026-02-01T02:00:00+02:00', id: 99999, ignored: true } });
          assert.deepEqual(updated, { id: expense.id, storeId: 9101, expenseTypeId: 7101,
            value: 12.345, description: '', date: '2026-02-01T00:00:00.000Z' });
          const reassigned = await call('patch', item, { id: expense.id, body: { storeId: 9102, expenseTypeId: 7102 } });
          assert.equal(reassigned.storeId, 9102); assert.equal(reassigned.expenseTypeId, 7102);
          const template = await call('patch', preItem, { id: pre.id, body: {
            storeId: '9101.75', expenseTypeId: '7101.75', isActived: false, description: '  Literal template  ', id: 99999,
          } });
          assert.deepEqual(template, { id: pre.id, storeId: 9101, expenseTypeId: 7101,
            isActived: false, description: '  Literal template  ' });
          assert.deepEqual(await call('patch', item, { id: expense.id, body: {} }), reassigned);
          assert.deepEqual(await call('patch', preItem, { id: pre.id, body: {} }), template);
          const after = await snapshot();
          assert.deepEqual(after.allocations, before.allocations);
          assert.deepEqual(after.preAllocations, before.preAllocations);
        });

        await t.test('null mandatory fields, date-only values and allocation updates retain persistence errors without writes', async () => {
          const before = await snapshot();
          for (const [route, id, keys] of [[item, expense.id, ['storeId', 'expenseTypeId', 'description', 'value', 'date']],
            [preItem, pre.id, ['storeId', 'expenseTypeId', 'description', 'isActived']]]) {
            for (const key of keys) await call('patch', route, { id, body: { [key]: null }, status: 500 });
            for (const apportionments of [[], [allocation()], null]) {
              await call('patch', route, { id, body: { apportionments, description: 'Must roll back' }, status: 500 });
            }
            await call('patch', route, { id, body: { apportionments: {} }, status: 400 });
          }
          await call('patch', item, { id: expense.id, body: { date: '2026-02-01' }, status: 500 });
          await call('patch', item, { id: expense.id, body: { value: 0 }, status: 400 });
          await call('patch', preItem, { id: pre.id, body: { isActived: 'false' }, status: 400 });
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('FK failures, malformed paths and missing records preserve the current errors and rows', async () => {
          const before = await snapshot();
          for (const [route, id] of [[item, expense.id], [preItem, pre.id]]) {
            for (const body of [{ storeId: 99999 }, { expenseTypeId: 99999 }]) {
              await call('patch', route, { id, body, status: 400 });
            }
            for (const method of ['get', 'patch', 'delete']) {
              await call(method, route, { id: 'bad', body: method === 'patch' ? {} : undefined, status: 400 });
              await call(method, route, { id: 99999, body: method === 'patch' ? {} : undefined, status: 404 });
            }
          }
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('restrictive allocations block deletion atomically and removal returns the scalar parent', async () => {
          const before = await snapshot();
          for (const [route, id] of [[item, expense.id], [preItem, pre.id]]) {
            await call('delete', route, { role: 'other', id, status: 400 });
          }
          assert.deepEqual(await snapshot(), before);
          await prisma.expenseApportionment.delete({ where: { id: expenseAllocation.id } });
          await prisma.preExpenseApportionment.delete({ where: { id: preAllocation.id } });
          const removed = await call('delete', item, { role: 'other', id: expense.id });
          assert.deepEqual(removed, { ...before.expenses[0], date: before.expenses[0].date.toISOString() });
          assert.deepEqual(await call('delete', preItem, { role: 'other', id: pre.id }), before.preExpenses[0]);
          assert.deepEqual(await call('get', root), []);
          await call('get', preRoot, { status: 400 });
          assert.deepEqual(await snapshot(), { expenses: [], preExpenses: [], allocations: [], preAllocations: [] });
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
