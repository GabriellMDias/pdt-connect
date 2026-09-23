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
exports.DisplayAdminController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const permissions_decorator_1 = require("../auth/decorators/permissions.decorator");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permissions_guard_1 = require("../auth/guards/permissions.guard");
const display_service_1 = require("./display.service");
const create_display_dto_1 = require("./dto/create-display.dto");
const link_display_dto_1 = require("./dto/link-display.dto");
const lookup_display_pairing_dto_1 = require("./dto/lookup-display-pairing.dto");
const unlink_display_dto_1 = require("./dto/unlink-display.dto");
const update_display_configuration_dto_1 = require("./dto/update-display-configuration.dto");
let DisplayAdminController = class DisplayAdminController {
    constructor(displayService) {
        this.displayService = displayService;
    }
    listDisplays() {
        return this.displayService.listDisplays();
    }
    createDisplay(dto) {
        return this.displayService.createDisplay(dto);
    }
    getDisplay(displayId) {
        return this.displayService.getDisplay(displayId);
    }
    updateDisplay(displayId, dto) {
        return this.displayService.updateConfiguration(displayId, dto);
    }
    unlinkDisplay(req, displayId, dto) {
        return this.displayService.unlinkDisplay(displayId, Number(req.user?.id ?? req.user?.userId), dto);
    }
    linkDisplay(req, displayId, dto) {
        return this.displayService.linkDisplay(displayId, Number(req.user?.id ?? req.user?.userId), dto);
    }
    deleteDisplay(displayId) {
        return this.displayService.deleteDisplay(displayId);
    }
    lookupPairing(dto) {
        return this.displayService.lookupPairing(dto);
    }
};
exports.DisplayAdminController = DisplayAdminController;
__decorate([
    (0, common_1.Get)(),
    (0, permissions_decorator_1.Permissions)("displays:consultar"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], DisplayAdminController.prototype, "listDisplays", null);
__decorate([
    (0, common_1.Post)(),
    (0, permissions_decorator_1.Permissions)("displays:editar"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_display_dto_1.CreateDisplayDto]),
    __metadata("design:returntype", void 0)
], DisplayAdminController.prototype, "createDisplay", null);
__decorate([
    (0, common_1.Get)(":id"),
    (0, permissions_decorator_1.Permissions)("displays:consultar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], DisplayAdminController.prototype, "getDisplay", null);
__decorate([
    (0, common_1.Patch)(":id"),
    (0, permissions_decorator_1.Permissions)("displays:editar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_display_configuration_dto_1.UpdateDisplayConfigurationDto]),
    __metadata("design:returntype", void 0)
], DisplayAdminController.prototype, "updateDisplay", null);
__decorate([
    (0, common_1.Post)(":id/unlink"),
    (0, common_1.HttpCode)(200),
    (0, permissions_decorator_1.Permissions)("displays:editar"),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, unlink_display_dto_1.UnlinkDisplayDto]),
    __metadata("design:returntype", void 0)
], DisplayAdminController.prototype, "unlinkDisplay", null);
__decorate([
    (0, common_1.Post)(":id/link"),
    (0, common_1.HttpCode)(200),
    (0, permissions_decorator_1.Permissions)("displays:vincular"),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, link_display_dto_1.LinkDisplayDto]),
    __metadata("design:returntype", void 0)
], DisplayAdminController.prototype, "linkDisplay", null);
__decorate([
    (0, common_1.Delete)(":id"),
    (0, common_1.HttpCode)(200),
    (0, permissions_decorator_1.Permissions)("displays:editar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], DisplayAdminController.prototype, "deleteDisplay", null);
__decorate([
    (0, common_1.Post)("pairing/lookup"),
    (0, common_1.HttpCode)(200),
    (0, permissions_decorator_1.Permissions)("displays:vincular"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [lookup_display_pairing_dto_1.LookupDisplayPairingDto]),
    __metadata("design:returntype", void 0)
], DisplayAdminController.prototype, "lookupPairing", null);
exports.DisplayAdminController = DisplayAdminController = __decorate([
    (0, swagger_1.ApiTags)("display-admin"),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    (0, common_1.Controller)("displays"),
    __metadata("design:paramtypes", [display_service_1.DisplayService])
], DisplayAdminController);
//# sourceMappingURL=display-admin.controller.js.map