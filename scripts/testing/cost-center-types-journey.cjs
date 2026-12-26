const assert = require('node:assert/strict');
const { withCostCenterTypesFixture, rejectNotificationCommits } = require('../../apps/api/test/support/cost-center-types-application.cjs');
const { AccountController } = require('../../apps/api/src/config/users/account.controller');
const { PermissionsController } = require('../../apps/api/src/config/permissions/permissions.controller');
const { PermissionsService } = require('../../apps/api/src/config/permissions/permissions.service');
const { StoresController } = require('../../apps/api/src/config/stores/stores.controller');
const { StoresService } = require('../../apps/api/src/config/stores/stores.service');
const { runCostCenterTypesJourney } = require('../../apps/web/test/cost-center-types-journey.cjs');

async function exerciseRecovery({ system, fixture, erp }) {
  const { app, users, password, prisma } = system;
  const query = async sql => (await erp.client.query(sql)).rows;
  const headers = () => query('SELECT * FROM tipocentrocusto ORDER BY id');
  const legacy = await headers();
  const readAllocation = async () => ({
    types: await prisma.costCenterType.findMany({ include: { costCenterTypeItems: true } }),
    headers: await headers(),
    items: await query('SELECT * FROM centrocustoitem ORDER BY id'),
    receipts: await query(`
      SELECT request_id, user_id, vr_type_id, pdt_type_id, pdt_started_at, created_at
      FROM pdtconnect.manual_cost_center_type_receipts
    `),
  });
  const restoreCommits = await rejectNotificationCommits(fixture.client);
  let original;
  await runCostCenterTypesJourney({
    app, users, password,
    async afterFailure(key) {
      original = await readAllocation();
      const { types, headers, items, receipts } = original;
      assert.equal(types.length, 1);
      const [{ id, id_costcentertype_vr: vrId, description, costCenterTypeItems }] = types;
      assert.equal(description, 'Rateio sintético');
      assert.deepEqual(costCenterTypeItems.map(i => [i.costCenterId, i.storeId, i.percentage]), [[9101, 9201, 100]]);
      assert.deepEqual(headers.slice(0, -1), legacy);
      assert.equal(headers.at(-1).id, vrId);
      assert.equal(headers.at(-1).descricao, description);
      assert.deepEqual(items.map(i => [i.id_centrocusto, i.centrocusto3, i.id_loja, i.percentual]), [[vrId, 1, 9201, 100]]);
      assert.deepEqual(receipts.map(r => [r.request_id, r.user_id, r.vr_type_id, r.pdt_type_id]), [[key, users.full.id, vrId, id]]);
      assert.deepEqual(await prisma.pendingCostCenterTypeNotification.findMany({
        select: { requestId: true, costCenterTypeId: true },
      }), [{ requestId: key, costCenterTypeId: id }]);
      assert.equal(await prisma.notification.count(), 0);
      assert.equal(await prisma.notificationRecipient.count(), 0);
      await restoreCommits();
      return id;
    },
  });
  // Compare generated item IDs as well. A delete/reinsert would preserve totals and counts.
  assert.deepEqual(await readAllocation(), original);
  assert.equal(await prisma.pendingCostCenterTypeNotification.count(), 0);
  assert.equal(await prisma.notification.count(), 1);
  assert.equal(await prisma.notificationRecipient.count(), 1);
}

withCostCenterTypesFixture(exerciseRecovery, {
  controllers: [AccountController, PermissionsController, StoresController],
  providers: [PermissionsService, StoresService],
}).then(() => {
  console.log('Reenvio confirmado na Web com um único rateio nos dois bancos e um aviso na caixa do destinatário.');
}).catch(error => { console.error(error.stack); process.exitCode = 1; });
