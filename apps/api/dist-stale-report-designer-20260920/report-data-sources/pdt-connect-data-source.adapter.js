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
exports.PdtConnectDataSourceAdapter = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const pg_1 = require("pg");
const postgres_catalog_adapter_1 = require("./postgres-catalog.adapter");
const postgres_introspection_utils_1 = require("./postgres-introspection.utils");
let PdtConnectDataSourceAdapter = class PdtConnectDataSourceAdapter extends postgres_catalog_adapter_1.PostgresCatalogAdapter {
    constructor() {
        super();
        this.source = client_1.DataDictionarySource.PDT_CONNECT;
        this.allowedSchemas = (0, postgres_introspection_utils_1.parseAllowedSchemas)(process.env.DATA_DICTIONARY_PDT_CONNECT_SCHEMAS, ["public"]);
        const raw = process.env.DATABASE_URL;
        this.pool = raw
            ? new pg_1.Pool({
                connectionString: (0, postgres_introspection_utils_1.sanitizePostgresConnectionString)(raw),
                application_name: "pdt-connect-data-dictionary",
                max: 3,
            })
            : null;
    }
    async onModuleDestroy() {
        await this.pool?.end();
    }
    async withClient(callback) {
        if (!this.pool) {
            throw new common_1.ServiceUnavailableException("DATABASE_URL não configurado para introspecção do PDT Connect.");
        }
        const client = await this.pool.connect();
        try {
            return await callback(client);
        }
        finally {
            client.release();
        }
    }
};
exports.PdtConnectDataSourceAdapter = PdtConnectDataSourceAdapter;
exports.PdtConnectDataSourceAdapter = PdtConnectDataSourceAdapter = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [])
], PdtConnectDataSourceAdapter);
//# sourceMappingURL=pdt-connect-data-source.adapter.js.map