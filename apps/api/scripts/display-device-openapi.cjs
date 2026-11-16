const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DisplayController } = require('../src/display/display.controller');
const { DisplayContentController } = require('../src/display/display-content.controller');
const { DisplayContentService } = require('../src/display/display-content.service');
const { DisplayService } = require('../src/display/display.service');
const { DisplayAuthGuard } = require('../src/display/display-auth.guard');
const { DisplayPairingRateLimitGuard } = require('../src/display/display-pairing-rate-limit.guard');
const { DisplayWeatherService } = require('../src/display-weather/display-weather.service');
const { MobileUpdatesService } = require('../src/mobile-updates/mobile-updates.service');

async function displayDeviceOpenApi() {
  const document = await controllerOpenApi({
    controllers: [DisplayController, DisplayContentController],
    providers: [DisplayService, DisplayWeatherService, MobileUpdatesService, DisplayContentService],
    guards: [DisplayAuthGuard, DisplayPairingRateLimitGuard],
    description: 'Pareamento, heartbeat, configuração, conteúdo e clima do dispositivo Display',
  });
  // App-release is part of the separate release contract.
  const paths = ['/api/displays/pairing-requests', '/api/displays/pairing-status', '/api/displays/heartbeat', '/api/displays/configuration',
    '/api/displays/content/manifest', '/api/displays/content/media/{mediaId}', '/api/displays/content/product-images/{listingId}/{productId}/{imageHash}',
    '/api/displays/weather'];
  document.paths = Object.fromEntries(paths.map((path) => [path, document.paths[path]]));
  delete document.components.schemas.DisplayDeviceReleaseEntity;
  delete document.components.schemas.DisplayReleaseErrorEntity;
  return document;
}
module.exports = { displayDeviceOpenApi };
