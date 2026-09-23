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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportDataSourceRegistry = void 0;
const common_1 = require("@nestjs/common");
const pdt_connect_data_source_adapter_1 = require("./pdt-connect-data-source.adapter");
const vrmaster_data_source_adapter_1 = require("./vrmaster-data-source.adapter");
let ReportDataSourceRegistry = class ReportDataSourceRegistry {
    constructor(vrMaster, pdtConnect) {
        this.adapters = new Map([
            [vrMaster.source, vrMaster],
            [pdtConnect.source, pdtConnect],
        ]);
    }
    get(source) {
        const adapter = this.adapters.get(source);
        if (!adapter) {
            throw new common_1.BadRequestException("Fonte de dados não suportada.");
        }
        return adapter;
    }
};
exports.ReportDataSourceRegistry = ReportDataSourceRegistry;
exports.ReportDataSourceRegistry = ReportDataSourceRegistry = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [vrmaster_data_source_adapter_1.VrMasterDataSourceAdapter,
        pdt_connect_data_source_adapter_1.PdtConnectDataSourceAdapter])
], ReportDataSourceRegistry);
//# sourceMappingURL=report-data-source.registry.js.map