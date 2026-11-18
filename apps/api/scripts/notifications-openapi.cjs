const { controllerOpenApi } = require('./controller-openapi.cjs');
const { NotificationsController } = require('../src/notifications/notifications.controller');
const { NotificationsService } = require('../src/notifications/notifications.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');

async function notificationsOpenApi() {
  return controllerOpenApi({
    controllers: [NotificationsController], providers: [NotificationsService], guards: [JwtAuthGuard],
    description: 'Notificações da própria identidade, criação de destinatários, leitura, exclusão e eventos SSE',
  });
}
module.exports = { notificationsOpenApi };
