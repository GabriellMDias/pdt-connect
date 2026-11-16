const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DisplayController } = require('../src/display/display.controller');
const { DisplayService } = require('../src/display/display.service');
const { DisplayAuthGuard } = require('../src/display/display-auth.guard');
const { DisplayPairingRateLimitGuard } = require('../src/display/display-pairing-rate-limit.guard');
const { DisplayWeatherService } = require('../src/display-weather/display-weather.service');
const { MobileUpdatesService } = require('../src/mobile-updates/mobile-updates.service');

async function displayDeviceOpenApi() {
  const document = await controllerOpenApi({
    controllers: [DisplayController],
    providers: [DisplayService, DisplayWeatherService, MobileUpdatesService],
    guards: [DisplayAuthGuard, DisplayPairingRateLimitGuard],
    description: 'Pareamento, heartbeat e configuração do dispositivo Display',
  });
  // The other routes in this controller have independent content/release contracts.
  const paths = ['/api/displays/pairing-requests', '/api/displays/pairing-status', '/api/displays/heartbeat', '/api/displays/configuration'];
  document.paths = Object.fromEntries(paths.map((path) => [path, document.paths[path]]));
  return document;
}
module.exports = { displayDeviceOpenApi };
