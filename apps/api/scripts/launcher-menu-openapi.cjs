const { controllerOpenApi } = require('./controller-openapi.cjs');
const { LauncherMenuController } = require('../src/launcher-menu/launcher-menu.controller');
const { LauncherMenuService } = require('../src/launcher-menu/launcher-menu.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function launcherMenuOpenApi() {
  return controllerOpenApi({
    controllers: [LauncherMenuController], providers: [LauncherMenuService], guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Seções compartilhadas de menu, autorização, hierarquia e exclusão com vínculos',
  });
}
module.exports = { launcherMenuOpenApi };
