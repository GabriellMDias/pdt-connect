"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayProductListingModule = void 0;
const common_1 = require("@nestjs/common");
const axios_1 = require("@nestjs/axios");
const prisma_module_1 = require("../db/prisma/prisma.module");
const pg_module_1 = require("../db/pg/pg.module");
const display_product_image_service_1 = require("./display-product-image.service");
const display_product_image_storage_1 = require("./display-product-image.storage");
const display_product_listing_controller_1 = require("./display-product-listing.controller");
const display_product_listing_service_1 = require("./display-product-listing.service");
const display_product_snapshot_service_1 = require("./display-product-snapshot.service");
let DisplayProductListingModule = class DisplayProductListingModule {
};
exports.DisplayProductListingModule = DisplayProductListingModule;
exports.DisplayProductListingModule = DisplayProductListingModule = __decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule, pg_module_1.PgModule, axios_1.HttpModule],
        controllers: [display_product_listing_controller_1.DisplayProductListingController],
        providers: [
            display_product_listing_service_1.DisplayProductListingService,
            display_product_image_service_1.DisplayProductImageService,
            display_product_snapshot_service_1.DisplayProductSnapshotService,
            {
                provide: display_product_image_storage_1.DisplayProductImageStorage,
                useClass: display_product_image_storage_1.FilesystemDisplayProductImageStorage,
            },
        ],
        exports: [display_product_image_service_1.DisplayProductImageService, display_product_snapshot_service_1.DisplayProductSnapshotService],
    })
], DisplayProductListingModule);
//# sourceMappingURL=display-product-listing.module.js.map