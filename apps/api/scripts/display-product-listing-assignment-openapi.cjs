const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DisplayProductListingAssignmentController } = require('../src/display/display-product-listing.controller');
const { DisplayProductListingAssignmentService } = require('../src/display/display-product-listing.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function displayProductListingAssignmentOpenApi() {
  return controllerOpenApi({
    controllers: [DisplayProductListingAssignmentController],
    providers: [DisplayProductListingAssignmentService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Vínculos de listas de produtos ao Display lógico',
  });
}

module.exports = { displayProductListingAssignmentOpenApi };
