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
exports.ReportSqlService = void 0;
exports.normalizeSql = normalizeSql;
exports.extractParameters = extractParameters;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const report_data_source_registry_1 = require("../report-data-sources/report-data-source.registry");
const forbidden = /\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|call|do|vacuum|analyze|merge)\b/i;
const dangerousFunction = /\b(pg_read_file|pg_read_binary_file|pg_ls_dir|pg_stat_file|lo_import|lo_export|dblink_exec|pg_terminate_backend|pg_cancel_backend|set_config)\s*\(/i;
let ReportSqlService = class ReportSqlService {
    constructor(sources, config) {
        this.sources = sources;
        this.config = config;
    }
    validate(sql) {
        const normalized = normalizeSql(sql);
        return {
            ok: true,
            sqlText: normalized,
            parameterNames: extractParameters(normalized),
        };
    }
    compile(sql, definitions) {
        const normalized = normalizeSql(sql);
        const byName = new Map(definitions.map((item) => [item.name, item]));
        const values = [];
        const order = [];
        const positions = new Map();
        const text = transformSql(normalized, (name) => {
            const definition = byName.get(name);
            if (!definition)
                throw new common_1.BadRequestException(`O parâmetro :${name} não está cadastrado.`);
            let position = positions.get(name);
            if (!position) {
                const raw = definition.sampleValue ?? definition.defaultValue;
                if (raw === undefined || raw === null || raw === "") {
                    throw new common_1.BadRequestException(`Informe valor de teste para o parâmetro ${name}.`);
                }
                values.push(convertValue(name, definition.type, raw));
                order.push(name);
                position = values.length;
                positions.set(name, position);
            }
            return `$${position}`;
        });
        return { text, values, parameterNames: order };
    }
    async execute(source, sql, parameters, limit = 20) {
        const compiled = this.compile(sql, parameters);
        const timeout = this.config.get("REPORT_DESIGNER_QUERY_TIMEOUT_MS") ?? 10_000;
        return this.sources
            .get(source)
            .executeReadOnly(compiled.text, compiled.values, limit, timeout);
    }
};
exports.ReportSqlService = ReportSqlService;
exports.ReportSqlService = ReportSqlService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [report_data_source_registry_1.ReportDataSourceRegistry,
        config_1.ConfigService])
], ReportSqlService);
function normalizeSql(input) {
    if (!input?.trim())
        throw new common_1.BadRequestException("Informe a SQL do relatório.");
    const sql = input.trim();
    const semicolons = positionsOutsideSyntax(sql, ";");
    let normalized = sql;
    if (semicolons.length) {
        const last = sql.trimEnd().length - 1;
        if (semicolons.length !== 1 || semicolons[0] !== last) {
            throw new common_1.BadRequestException("Apenas uma instrução SQL é permitida.");
        }
        normalized = sql.slice(0, last).trimEnd();
    }
    const masked = maskSyntax(normalized);
    if (!/^\s*(?:--[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*(select|with)\b/i.test(normalized)) {
        throw new common_1.BadRequestException("A SQL deve iniciar com SELECT ou WITH.");
    }
    if (forbidden.test(masked))
        throw new common_1.BadRequestException("A SQL contém comando não permitido.");
    if (dangerousFunction.test(masked))
        throw new common_1.BadRequestException("A SQL contém função não permitida.");
    return normalized;
}
function extractParameters(sql) {
    const names = [];
    transformSql(sql, (name) => {
        if (!names.includes(name))
            names.push(name);
        return `:${name}`;
    });
    return names;
}
function transformSql(sql, replace) {
    let out = "";
    for (let i = 0; i < sql.length;) {
        const end = syntaxEnd(sql, i);
        if (end !== i) {
            out += sql.slice(i, end);
            i = end;
            continue;
        }
        if (sql[i] === ":" &&
            sql[i - 1] !== ":" &&
            sql[i + 1] !== ":" &&
            /[A-Za-z_]/.test(sql[i + 1] ?? "")) {
            const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(sql.slice(i + 1));
            out += replace(match[0]);
            i += match[0].length + 1;
            continue;
        }
        out += sql[i++];
    }
    return out;
}
function syntaxEnd(sql, start) {
    const c = sql[start], n = sql[start + 1];
    if (c === "'") {
        for (let i = start + 1; i < sql.length; i++) {
            if (sql[i] === "'" && sql[i + 1] === "'")
                i++;
            else if (sql[i] === "'")
                return i + 1;
        }
        return sql.length;
    }
    if (c === '"') {
        for (let i = start + 1; i < sql.length; i++) {
            if (sql[i] === '"' && sql[i + 1] === '"')
                i++;
            else if (sql[i] === '"')
                return i + 1;
        }
        return sql.length;
    }
    if (c === "-" && n === "-") {
        const end = sql.indexOf("\n", start + 2);
        return end < 0 ? sql.length : end + 1;
    }
    if (c === "/" && n === "*") {
        const end = sql.indexOf("*/", start + 2);
        return end < 0 ? sql.length : end + 2;
    }
    if (c === "$") {
        const m = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(start));
        if (m) {
            const end = sql.indexOf(m[0], start + m[0].length);
            return end < 0 ? sql.length : end + m[0].length;
        }
    }
    return start;
}
function maskSyntax(sql) {
    let out = "";
    for (let i = 0; i < sql.length;) {
        const end = syntaxEnd(sql, i);
        if (end !== i) {
            out += " ".repeat(end - i);
            i = end;
        }
        else
            out += sql[i++];
    }
    return out;
}
function positionsOutsideSyntax(sql, char) {
    const result = [];
    for (let i = 0; i < sql.length;) {
        const end = syntaxEnd(sql, i);
        if (end !== i)
            i = end;
        else {
            if (sql[i] === char)
                result.push(i);
            i++;
        }
    }
    return result;
}
function convertValue(name, type, value) {
    const invalid = () => {
        throw new common_1.BadRequestException(`Valor incompatível com o tipo ${type} do parâmetro ${name}.`);
    };
    if (type === "integer") {
        const n = Number(value);
        if (!Number.isInteger(n))
            return invalid();
        return n;
    }
    if (type === "decimal" || type === "number") {
        const n = Number(String(value).replace(",", "."));
        if (!Number.isFinite(n))
            return invalid();
        return n;
    }
    if (type === "boolean") {
        if (typeof value === "boolean")
            return value;
        if (["true", "1"].includes(String(value).toLowerCase()))
            return true;
        if (["false", "0"].includes(String(value).toLowerCase()))
            return false;
        return invalid();
    }
    if (type === "multiSelect") {
        const values = Array.isArray(value) ? value : String(value).split(",");
        if (!values.length)
            return invalid();
        return values;
    }
    if (type === "uuid" &&
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value)))
        return invalid();
    return String(value);
}
//# sourceMappingURL=report-sql.service.js.map