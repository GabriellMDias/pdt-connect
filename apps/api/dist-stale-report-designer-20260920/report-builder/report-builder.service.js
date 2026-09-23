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
exports.ReportBuilderService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../db/prisma/prisma.service");
const report_layout_types_1 = require("./report-layout.types");
const print_when_expression_1 = require("./print-when-expression");
const json = (value) => value;
let ReportBuilderService = class ReportBuilderService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    list() {
        return this.prisma.report.findMany({
            include: {
                draftVersion: {
                    select: { id: true, version: true, revision: true, updatedAt: true },
                },
                publishedVersion: {
                    select: { id: true, version: true, publishedAt: true },
                },
            },
            orderBy: { name: "asc" },
        });
    }
    async create(dto) {
        try {
            return await this.prisma.$transaction(async (tx) => {
                const permissionCode = dto.controlAccess
                    ? `reports:execute:${dto.key}`
                    : null;
                if (permissionCode)
                    await tx.permission.upsert({
                        where: { code: permissionCode },
                        update: { label: `Executar relatório: ${dto.name.trim()}` },
                        create: {
                            code: permissionCode,
                            label: `Executar relatório: ${dto.name.trim()}`,
                            useStorePermission: false,
                        },
                    });
                const report = await tx.report.create({
                    data: {
                        key: dto.key,
                        name: dto.name.trim(),
                        description: dto.description?.trim() || null,
                        dataSource: dto.dataSource,
                        controlAccess: dto.controlAccess ?? false,
                        permissionCode,
                    },
                });
                const layout = (0, report_layout_types_1.defaultLayout)();
                const draft = await tx.reportVersion.create({
                    data: {
                        reportId: report.id,
                        version: 1,
                        pageConfig: json(report_layout_types_1.DEFAULT_PAGE_CONFIG),
                        layout: json(layout),
                        parameters: [],
                        fields: [],
                        variables: [],
                        groups: [],
                    },
                });
                await tx.report.update({
                    where: { id: report.id },
                    data: { draftVersionId: draft.id },
                });
                return { ...report, draftVersion: draft };
            });
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                error.code === "P2002")
                throw new common_1.ConflictException("Já existe um relatório com esta chave.");
            throw error;
        }
    }
    async get(id) {
        const report = await this.prisma.report.findUnique({
            where: { id },
            include: { draftVersion: true, publishedVersion: true },
        });
        if (!report)
            throw new common_1.NotFoundException("Relatório não encontrado.");
        return report;
    }
    async draft(id) {
        const report = await this.get(id);
        if (report.draftVersion)
            return { report: stripVersions(report), version: report.draftVersion };
        if (!report.publishedVersion)
            throw new common_1.NotFoundException("Relatório não possui versão disponível.");
        const source = report.publishedVersion;
        const created = await this.prisma.$transaction(async (tx) => {
            const max = await tx.reportVersion.aggregate({
                where: { reportId: id },
                _max: { version: true },
            });
            const version = await tx.reportVersion.create({
                data: {
                    reportId: id,
                    version: (max._max.version ?? 0) + 1,
                    schemaVersion: source.schemaVersion,
                    sqlText: source.sqlText,
                    pageConfig: source.pageConfig,
                    layout: source.layout,
                    parameters: source.parameters,
                    fields: source.fields,
                    variables: source.variables,
                    groups: source.groups,
                },
            });
            await tx.report.update({
                where: { id },
                data: { draftVersionId: version.id },
            });
            return version;
        });
        return { report: stripVersions(report), version: created };
    }
    async saveDraft(id, dto) {
        const current = await this.draft(id);
        validateDraft(dto);
        const result = await this.prisma.reportVersion.updateMany({
            where: {
                id: current.version.id,
                status: client_1.ReportVersionStatus.DRAFT,
                revision: dto.revision,
            },
            data: {
                sqlText: dto.sqlText,
                pageConfig: json(dto.pageConfig),
                layout: json(dto.layout),
                parameters: json(dto.parameters),
                fields: json(dto.fields),
                variables: json(dto.variables),
                groups: json(dto.groups),
                revision: { increment: 1 },
            },
        });
        if (result.count !== 1)
            throw new common_1.ConflictException("O draft foi alterado em outra sessão. Recarregue antes de salvar.");
        return this.draft(id);
    }
    async publish(id) {
        const { version } = await this.draft(id);
        if (!version.sqlText.trim())
            throw new common_1.BadRequestException("Informe a SQL antes de publicar.");
        const checksum = (0, crypto_1.createHash)("sha256")
            .update(JSON.stringify({
            sqlText: version.sqlText,
            pageConfig: version.pageConfig,
            layout: version.layout,
            parameters: version.parameters,
            fields: version.fields,
            variables: version.variables,
            groups: version.groups,
        }))
            .digest("hex");
        return this.prisma.$transaction(async (tx) => {
            const published = await tx.reportVersion.update({
                where: { id: version.id },
                data: {
                    status: client_1.ReportVersionStatus.PUBLISHED,
                    publishedAt: new Date(),
                    checksum,
                },
            });
            await tx.report.update({
                where: { id },
                data: { publishedVersionId: published.id, draftVersionId: null },
            });
            return published;
        });
    }
};
exports.ReportBuilderService = ReportBuilderService;
exports.ReportBuilderService = ReportBuilderService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ReportBuilderService);
function stripVersions(report) {
    const { draftVersion: _draft, publishedVersion: _published, ...plain } = report;
    return plain;
}
function validateDraft(dto) {
    const layout = dto.layout;
    if (!Array.isArray(layout.bands) ||
        !layout.bands.some((band) => band.id === "detail" || band.type === "detail")) {
        throw new common_1.BadRequestException("A Detail Band é obrigatória.");
    }
    for (const band of layout.bands) {
        (0, print_when_expression_1.validatePrintWhenExpression)(band.printWhenExpression);
        for (const component of band.components ?? [])
            (0, print_when_expression_1.validatePrintWhenExpression)(component.printWhenExpression);
    }
}
//# sourceMappingURL=report-builder.service.js.map