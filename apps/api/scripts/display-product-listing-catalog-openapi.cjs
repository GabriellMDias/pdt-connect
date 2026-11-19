const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DisplayProductListingController } = require('../src/display-product-listing/display-product-listing.controller');
const { DisplayProductListingService } = require('../src/display-product-listing/display-product-listing.service');
const { DisplayProductImageService } = require('../src/display-product-listing/display-product-image.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function displayProductListingCatalogOpenApi() {
  return controllerOpenApi({
    controllers: [DisplayProductListingController],
    providers: [DisplayProductListingService, DisplayProductImageService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Cadastro, busca no ERP, seleção e prévia de produtos das listagens do Display',
  });
}

module.exports = { displayProductListingCatalogOpenApi };
