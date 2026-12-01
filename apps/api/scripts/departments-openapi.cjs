const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DepartmentsController } = require('../src/adm/departments/departments.controller');
const { DepartmentsService } = require('../src/adm/departments/departments.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');

async function departmentsOpenApi() {
  return controllerOpenApi({
    controllers: [DepartmentsController],
    providers: [DepartmentsService],
    guards: [JwtAuthGuard],
    description: 'Cadastro de departamentos e importação da hierarquia mercadológica do VRMaster',
  });
}

module.exports = { departmentsOpenApi };
