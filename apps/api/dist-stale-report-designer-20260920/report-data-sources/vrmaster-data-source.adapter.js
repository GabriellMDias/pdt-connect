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
exports.VrMasterDataSourceAdapter = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const pg_service_1 = require("../db/pg/pg.service");
const postgres_catalog_adapter_1 = require("./postgres-catalog.adapter");
const postgres_introspection_utils_1 = require("./postgres-introspection.utils");
let VrMasterDataSourceAdapter = class VrMasterDataSourceAdapter extends postgres_catalog_adapter_1.PostgresCatalogAdapter {
    constructor(pg) {
        super();
        this.pg = pg;
        this.source = client_1.DataDictionarySource.VRMASTER;
        this.allowedSchemas = (0, postgres_introspection_utils_1.parseAllowedSchemas)(process.env.DATA_DICTIONARY_VRMASTER_SCHEMAS, ["public", "pdtconnect"]);
    }
    withClient(callback) {
        return this.pg.withClient(callback);
    }
};
exports.VrMasterDataSourceAdapter = VrMasterDataSourceAdapter;
exports.VrMasterDataSourceAdapter = VrMasterDataSourceAdapter = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [pg_service_1.PgService])
], VrMasterDataSourceAdapter);
//# sourceMappingURL=vrmaster-data-source.adapter.js.map