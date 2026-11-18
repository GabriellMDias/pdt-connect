const { controllerOpenApi } = require('./controller-openapi.cjs');
const { AccountController } = require('../src/config/users/account.controller');
const { UsersService } = require('../src/config/users/users.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');

async function accountOpenApi() {
  return controllerOpenApi({
    controllers: [AccountController], providers: [UsersService], guards: [JwtAuthGuard],
    description: 'Perfil e troca de senha da própria identidade, serialização e versão da credencial',
  });
}
module.exports = { accountOpenApi };
