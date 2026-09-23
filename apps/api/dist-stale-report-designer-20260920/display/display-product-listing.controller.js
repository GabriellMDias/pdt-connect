"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayProductListingAssignmentController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const permissions_decorator_1 = require("../auth/decorators/permissions.decorator");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permissions_guard_1 = require("../auth/guards/permissions.guard");
const create_display_product_listing_assignment_dto_1 = require("./dto/create-display-product-listing-assignment.dto");
const list_available_display_product_listings_query_dto_1 = require("./dto/list-available-display-product-listings.query.dto");
const reorder_display_product_listing_assignments_dto_1 = require("./dto/reorder-display-product-listing-assignments.dto");
const toggle_display_product_listing_assignment_dto_1 = require("./dto/toggle-display-product-listing-assignment.dto");
const display_product_listing_service_1 = require("./display-product-listing.service");
let DisplayProductListingAssignmentController = class DisplayProductListingAssignmentController {
    constructor(service) {
        this.service = service;
    }
    list(displayId) {
        return this.service.list(displayId);
    }
    listAvailable(displayId, query) {
        return this.service.listAvailable(displayId, query);
    }
    create(displayId, dto) {
        return this.service.create(displayId, dto);
    }
    reorder(displayId, dto) {
        return this.service.reorder(displayId, dto);
    }
    toggle(displayId, assignmentId, dto) {
        return this.service.toggle(displayId, assignmentId, dto);
    }
    remove(displayId, assignmentId) {
        return this.service.remove(displayId, assignmentId);
    }
};
exports.DisplayProductListingAssignmentController = DisplayProductListingAssignmentController;
__decorate([
    (0, common_1.Get)(),
    (0, permissions_decorator_1.Permissions)("displays:consultar"),
    __param(0, (0, common_1.Param)("displayId", new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], DisplayProductListingAssignmentController.prototype, "list", null);
__decorate([
    (0, common_1.Get)("available"),
    (0, permissions_decorator_1.Permissions)("displays:consultar", "display-product-listings:consultar"),
    __param(0, (0, common_1.Param)("displayId", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, list_available_display_product_listings_query_dto_1.ListAvailableDisplayProductListingsQueryDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingAssignmentController.prototype, "listAvailable", null);
__decorate([
    (0, common_1.Post)(),
    (0, permissions_decorator_1.Permissions)("displays:editar", "display-product-listings:consultar"),
    __param(0, (0, common_1.Param)("displayId", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, create_display_product_listing_assignment_dto_1.CreateDisplayProductListingAssignmentDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingAssignmentController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)("order"),
    (0, permissions_decorator_1.Permissions)("displays:editar"),
    __param(0, (0, common_1.Param)("displayId", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, reorder_display_product_listing_assignments_dto_1.ReorderDisplayProductListingAssignmentsDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingAssignmentController.prototype, "reorder", null);
__decorate([
    (0, common_1.Patch)(":assignmentId/active"),
    (0, permissions_decorator_1.Permissions)("displays:editar"),
    __param(0, (0, common_1.Param)("displayId", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Param)("assignmentId", new common_1.ParseUUIDPipe())),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, toggle_display_product_listing_assignment_dto_1.ToggleDisplayProductListingAssignmentDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingAssignmentController.prototype, "toggle", null);
__decorate([
    (0, common_1.Delete)(":assignmentId"),
    (0, permissions_decorator_1.Permissions)("displays:editar"),
    __param(0, (0, common_1.Param)("displayId", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Param)("assignmentId", new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], DisplayProductListingAssignmentController.prototype, "remove", null);
exports.DisplayProductListingAssignmentController = DisplayProductListingAssignmentController = __decorate([
    (0, swagger_1.ApiTags)("display-product-listings"),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    (0, common_1.Controller)("displays/:displayId/product-listings"),
    __metadata("design:paramtypes", [display_product_listing_service_1.DisplayProductListingAssignmentService])
], DisplayProductListingAssignmentController);
//# sourceMappingURL=display-product-listing.controller.js.map