const { controllerOpenApi } = require('./controller-openapi.cjs');
const { MobileDeviceController } = require('../src/mobile-device/mobile-device.controller');
const { MobileDeviceService } = require('../src/mobile-device/mobile-device.service');
const { DeviceRegistrationRateLimitGuard } = require('../src/mobile-device/device-registration-rate-limit.guard');
const { PrismaService } = require('../src/db/prisma/prisma.service');

function mobileDeviceCredentialOpenApi() {
  return controllerOpenApi({
    controllers: [MobileDeviceController],
    providers: [MobileDeviceService, PrismaService],
    guards: [DeviceRegistrationRateLimitGuard],
    description: 'Registro, provisionamento e credenciais de dispositivo Mobile',
  });
}
module.exports = { mobileDeviceCredentialOpenApi };
