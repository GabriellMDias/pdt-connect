const { controllerOpenApi } = require('./controller-openapi.cjs');
const { ExpensesController } = require('../src/adm/expenses/expenses.controller');
const { ExpensesService } = require('../src/adm/expenses/expenses.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');

async function expensesOpenApi() {
  return controllerOpenApi({
    controllers: [ExpensesController], providers: [ExpensesService], guards: [JwtAuthGuard],
    description: 'Despesas e pré-despesas, incluindo limites de roteamento e persistência dos rateios',
  });
}
module.exports = { expensesOpenApi };
