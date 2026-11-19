const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DisplayPlaylistController } = require('../src/display/display-playlist.controller');
const { DisplayPlaylistService } = require('../src/display/display-playlist.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function displayPlaylistOpenApi() {
  return controllerOpenApi({
    controllers: [DisplayPlaylistController],
    providers: [DisplayPlaylistService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Associações de playlists, agendamento e ordem do Display lógico',
  });
}

module.exports = { displayPlaylistOpenApi };
