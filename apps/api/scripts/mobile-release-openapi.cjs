const { controllerOpenApi } = require('./controller-openapi.cjs');
const { MobileUpdatesAdminController } = require('../src/mobile-updates/mobile-updates-admin.controller');
const { MobileUpdatesPublicController } = require('../src/mobile-updates/mobile-updates-public.controller');
const { MobileUpdatesService } = require('../src/mobile-updates/mobile-updates.service');
const { MobileUpdatesStorage } = require('../src/mobile-updates/mobile-updates.storage');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function mobileReleaseOpenApi() {
  return controllerOpenApi({
    controllers: [MobileUpdatesAdminController, MobileUpdatesPublicController],
    providers: [MobileUpdatesService, MobileUpdatesStorage],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Publicação e distribuição de APKs do PDT Mobile',
  });
}

module.exports = { mobileReleaseOpenApi };
