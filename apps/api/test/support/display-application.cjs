const { createAuthenticatedApplication, seedUsers } = require('./authenticated-application.cjs');
const { DisplayController } = require('../../src/display/display.controller');
const { DisplayAdminController } = require('../../src/display/display-admin.controller');
const { DisplayService } = require('../../src/display/display.service');
const { DisplayPairingRateLimitGuard } = require('../../src/display/display-pairing-rate-limit.guard');
const { DisplayWeatherService } = require('../../src/display-weather/display-weather.service');
const { MobileUpdatesService } = require('../../src/mobile-updates/mobile-updates.service');

async function seedDisplayOperators(prisma) {
  const seeded = await seedUsers(prisma, ['editor', 'linker', 'denied']);
  for (const [role, code] of [['editor', 'displays:editar'], ['linker', 'displays:vincular']]) {
    const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
    await prisma.userPermission.create({ data: { userId: seeded.users[role].id, permissionId: permission.id } });
  }
  return seeded;
}

function createDisplayApplication({ seed = seedDisplayOperators } = {}) {
  return createAuthenticatedApplication({
    // Keep the module order: static TV routes must precede the admin :id route.
    controllers: [DisplayController, DisplayAdminController],
    providers: [DisplayService, DisplayPairingRateLimitGuard,
      { provide: DisplayWeatherService, useValue: {} },
      { provide: MobileUpdatesService, useValue: {} }],
    seed,
  });
}
module.exports = { createDisplayApplication };
