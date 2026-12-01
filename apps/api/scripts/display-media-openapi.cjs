const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DisplayMediaController } = require('../src/display-media/display-media.controller');
const { DisplayMediaService } = require('../src/display-media/display-media.service');
const { DisplayMediaStorage } = require('../src/display-media/display-media.storage');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function displayMediaOpenApi() {
  return controllerOpenApi({
    controllers: [DisplayMediaController],
    providers: [DisplayMediaService, DisplayMediaStorage],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Catálogo, upload, prévia e itens de playlists de mídia do Display',
  });
}

module.exports = { displayMediaOpenApi };
