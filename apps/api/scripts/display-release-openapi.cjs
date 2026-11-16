const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DisplayController } = require('../src/display/display.controller');
const { DisplayService } = require('../src/display/display.service');
const { DisplayAuthGuard } = require('../src/display/display-auth.guard');
const { DisplayPairingRateLimitGuard } = require('../src/display/display-pairing-rate-limit.guard');
const { DisplayWeatherService } = require('../src/display-weather/display-weather.service');
const { DisplayUpdatesAdminController } = require('../src/mobile-updates/display-updates-admin.controller');
const { DisplayUpdatesPublicController } = require('../src/mobile-updates/display-updates-public.controller');
const { MobileUpdatesService } = require('../src/mobile-updates/mobile-updates.service');
const { MobileUpdatesStorage } = require('../src/mobile-updates/mobile-updates.storage');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function displayReleaseOpenApi() {
  const document = await controllerOpenApi({
    controllers: [DisplayController, DisplayUpdatesPublicController, DisplayUpdatesAdminController],
    providers: [DisplayService, DisplayWeatherService, MobileUpdatesService, MobileUpdatesStorage],
    guards: [DisplayAuthGuard, DisplayPairingRateLimitGuard, JwtAuthGuard, PermissionsGuard],
    description: 'Publicação e distribuição de APKs do PDT Display',
  });
  document.paths = Object.fromEntries(Object.entries(document.paths).filter(([path]) =>
    path === '/api/displays/app-release' || path.startsWith('/api/display-updates/android/')));
  const models = ['DisplayAdminReleaseEntity', 'DisplayDeviceReleaseEntity', 'DisplayLatestReleaseEntity',
    'DisplayReleaseErrorEntity', 'UpdateMobileReleaseDto'];
  document.components.schemas = Object.fromEntries(models.map(name => [name, document.components.schemas[name]]));
  return document;
}

module.exports = { displayReleaseOpenApi };
