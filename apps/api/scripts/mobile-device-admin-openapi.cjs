const { controllerOpenApi } = require('./controller-openapi.cjs');
const { MobileDeviceAdminController } = require('../src/mobile-device/mobile-device-admin.controller');
const { MobileDeviceAdminService } = require('../src/mobile-device/mobile-device-admin.service');
const { PrismaService } = require('../src/db/prisma/prisma.service');

function mobileDeviceAdminOpenApi() {
  return controllerOpenApi({
    controllers: [MobileDeviceAdminController],
    providers: [MobileDeviceAdminService, PrismaService],
    description: 'Administração de dispositivos Mobile',
  });
}
module.exports = { mobileDeviceAdminOpenApi };
if (require.main === module) mobileDeviceAdminOpenApi().then((doc) => process.stdout.write(JSON.stringify(doc, null, 2)+'\n')).catch((e) => { console.error(e.message); process.exitCode = 1; });
