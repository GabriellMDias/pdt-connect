import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "crypto";
import type {
  DatabaseConnection as DatabaseConnectionModel,
  Prisma,
  Report as ReportModel,
  ReportVersion as ReportVersionModel
} from "@prisma/client";
import {
  DEFAULT_REPORT_BANDS,
  DEFAULT_REPORT_LAYOUT,
  DEFAULT_REPORT_PAGE_CONFIG,
  reportPageDimensions,
  type JsonObject,
  type Report,
  type ReportBandDefinition,
  type ReportComponentGroupDefinition,
  type ReportComponentDefinition,
  type ReportComponentType,
  type ReportField,
  type ReportGroup,
  type ReportLayout,
  type ReportLayoutElement,
  type ReportLayoutElementType,
  type ReportPageConfig,
  type ReportPageSize,
  type ReportParameter,
  type ReportVariable,
  type ReportVersionDTO
} from "@poc-report-builder/shared";
import { DatabaseConnectionsService } from "../database-connections/database-connections.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreateReportDto } from "./dto/create-report.dto";
import { UpdateReportDto } from "./dto/update-report.dto";
import { UpdateReportVersionDto } from "./dto/update-report-version.dto";

type ReportWithConnectionAndVersions = ReportModel & {
  connection?: DatabaseConnectionModel | null;
  versions?: ReportVersionModel[];
};

export interface ReportExecutionTarget {
  id: string;
  name: string;
  description?: string | null;
  connectionId: string;
  sql: string;
  currentVersionId: string;
  currentVersion: ReportVersionModel;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly databaseConnectionsService: DatabaseConnectionsService
  ) {}

  async findAll(): Promise<Report[]> {
    const reports = await this.prisma.report.findMany({
      include: {
        connection: true,
        versions: {
          orderBy: { version: "desc" },
          take: 1
        }
      },
      orderBy: { createdAt: "desc" }
    });

    return reports.map((report) => this.toReport(report));
  }

  async findOne(id: string): Promise<Report> {
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: {
        connection: true,
        versions: {
          orderBy: { version: "desc" },
          take: 1
        }
      }
    });
    if (!report) {
      throw new NotFoundException("Report not found");
    }

    return this.toReport(report);
  }

  async findRawById(id: string): Promise<ReportExecutionTarget> {
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: {
        versions: {
          orderBy: { version: "desc" },
          take: 1
        }
      }
    });
    if (!report) {
      throw new NotFoundException("Report not found");
    }

    const currentVersion = report.versions[0];
    if (!currentVersion) {
      throw new NotFoundException("Report version not found");
    }

    return {
      id: report.id,
      name: report.name,
      description: report.description,
      connectionId: report.connectionId,
      sql: currentVersion.sqlText,
      currentVersionId: currentVersion.id,
      currentVersion
    };
  }

  async create(dto: CreateReportDto): Promise<Report> {
    await this.databaseConnectionsService.findRawById(dto.connectionId);

    const report = await this.prisma.$transaction(async (tx) => {
      const createdReport = await tx.report.create({
        data: {
          name: dto.name,
          description: dto.description,
          connectionId: dto.connectionId,
          isActive: true
        }
      });

      await tx.reportVersion.create({
        data: {
          reportId: createdReport.id,
          version: 1,
          sqlText: dto.sql ?? "",
          pageConfig: this.toInputJson(DEFAULT_REPORT_PAGE_CONFIG),
          layout: this.toInputJson(this.defaultStoredLayout()),
          parameters: [],
          fields: [],
          variables: [],
          groups: [],
          isPublished: false
        }
      });

      return createdReport;
    });

    return this.findOne(report.id);
  }

  async update(id: string, dto: UpdateReportDto): Promise<Report> {
    await this.findRawById(id);
    if (dto.connectionId) {
      await this.databaseConnectionsService.findRawById(dto.connectionId);
    }

    const reportPatch: Prisma.ReportUpdateInput = {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.connectionId !== undefined ? { connection: { connect: { id: dto.connectionId } } } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {})
    };

    if (Object.keys(reportPatch).length > 0) {
      await this.prisma.report.update({
        where: { id },
        data: reportPatch
      });
    }

    if (this.hasVersionPatch(dto)) {
      await this.updateCurrentVersion(id, {
        sqlText: dto.sql ?? undefined,
        pageConfig: dto.pageConfig,
        layout: dto.layout,
        fields: dto.fields,
        parameters: dto.parameters,
        variables: dto.variables,
        groups: dto.groups
      });
    }

    return this.findOne(id);
  }

  async remove(id: string) {
    await this.findRawById(id);
    await this.prisma.report.delete({ where: { id } });
    return { ok: true };
  }

  async getCurrentVersion(reportId: string): Promise<ReportVersionDTO> {
    const report = await this.findRawById(reportId);
    return this.toVersionDTO(report.currentVersion);
  }

  async updateCurrentVersion(reportId: string, dto: UpdateReportVersionDto): Promise<ReportVersionDTO> {
    const report = await this.findRawById(reportId);
    const currentVersion = report.currentVersion;
    const nextPageConfig = this.asPageConfig(dto.pageConfig ?? this.readObject(dto.layout)?.pageConfig ?? currentVersion.pageConfig);

    const updatedVersion = await this.prisma.reportVersion.update({
      where: { id: currentVersion.id },
      data: {
        ...(dto.sqlText !== undefined || dto.sql !== undefined ? { sqlText: dto.sqlText ?? dto.sql ?? "" } : {}),
        ...(dto.pageConfig !== undefined || this.readObject(dto.layout)?.pageConfig !== undefined
          ? { pageConfig: this.toInputJson(nextPageConfig) }
          : {}),
        ...(dto.layout !== undefined ? { layout: this.toInputJson(this.toStoredLayout(dto.layout)) } : {}),
        ...(dto.parameters !== undefined ? { parameters: this.toInputJson(dto.parameters) } : {}),
        ...(dto.fields !== undefined ? { fields: this.toInputJson(dto.fields) } : {}),
        ...(dto.variables !== undefined ? { variables: this.toInputJson(dto.variables) } : {}),
        ...(dto.groups !== undefined ? { groups: this.toInputJson(dto.groups) } : {}),
        ...(dto.isPublished !== undefined ? { isPublished: dto.isPublished } : {})
      }
    });

    return this.toVersionDTO(updatedVersion);
  }

  toReport(report: ReportWithConnectionAndVersions): Report {
    const currentVersion = report.versions?.[0];
    const versionDTO = currentVersion ? this.toVersionDTO(currentVersion) : undefined;

    return {
      id: report.id,
      name: report.name,
      description: report.description,
      connectionId: report.connectionId,
      isActive: report.isActive,
      currentVersion: versionDTO,
      sql: versionDTO?.sqlText ?? null,
      fields: versionDTO?.fields ?? [],
      parameters: versionDTO?.parameters ?? [],
      variables: versionDTO?.variables ?? [],
      groups: versionDTO?.groups ?? [],
      layout: versionDTO?.layout ?? DEFAULT_REPORT_LAYOUT,
      createdAt: report.createdAt.toISOString(),
      updatedAt: report.updatedAt.toISOString(),
      connection: report.connection ? this.databaseConnectionsService.toPublicConnection(report.connection) : undefined
    };
  }

  toVersionDTO(version: ReportVersionModel): ReportVersionDTO {
    const pageConfig = this.asPageConfig(version.pageConfig);

    return {
      id: version.id,
      reportId: version.reportId,
      version: version.version,
      sqlText: version.sqlText,
      pageConfig,
      layout: this.asLayout(version.layout, pageConfig),
      parameters: this.asArray<ReportParameter>(version.parameters),
      fields: this.asArray<ReportField>(version.fields),
      variables: this.asArray<ReportVariable>(version.variables),
      groups: this.asArray<ReportGroup>(version.groups),
      isPublished: version.isPublished,
      createdAt: version.createdAt.toISOString(),
      updatedAt: version.updatedAt.toISOString()
    };
  }

  private hasVersionPatch(dto: UpdateReportDto): boolean {
    return (
      dto.sql !== undefined ||
      dto.fields !== undefined ||
      dto.parameters !== undefined ||
      dto.variables !== undefined ||
      dto.groups !== undefined ||
      dto.layout !== undefined ||
      dto.pageConfig !== undefined
    );
  }

  private asArray<T>(value: Prisma.JsonValue): T[] {
    return Array.isArray(value) ? (value as T[]) : [];
  }

  private asPageConfig(value: unknown): ReportPageConfig {
    const candidate = this.readObject(value);
    const size = this.isPageSize(candidate?.size) ? candidate.size : DEFAULT_REPORT_PAGE_CONFIG.size;
    const orientation = candidate?.orientation === "landscape" ? "landscape" : "portrait";
    const requestedDimensions = {
      widthPx: Math.max(200, Number(candidate?.widthPx ?? DEFAULT_REPORT_PAGE_CONFIG.widthPx)),
      heightPx: Math.max(200, Number(candidate?.heightPx ?? DEFAULT_REPORT_PAGE_CONFIG.heightPx))
    };
    const dimensions = size === "CUSTOM" ? requestedDimensions : reportPageDimensions(size, orientation, requestedDimensions);

    return {
      ...DEFAULT_REPORT_PAGE_CONFIG,
      ...(candidate ?? {}),
      size,
      orientation,
      unit: candidate?.unit === "mm" ? "mm" : "px",
      widthPx: dimensions.widthPx,
      heightPx: dimensions.heightPx
    };
  }

  private asLayout(value: Prisma.JsonValue, pageConfig: ReportPageConfig): ReportLayout {
    const storedLayout = this.toStoredLayout(value);
    const detailBand = storedLayout.bands.find((band) => band.type === "detail");
    const elements = (detailBand?.components ?? []).map((component) => this.componentToLegacyElement(component));

    return {
      pageConfig,
      bands: storedLayout.bands,
      componentGroups: storedLayout.componentGroups,
      page: {
        width: pageConfig.widthPx,
        height: pageConfig.heightPx,
        margin: pageConfig.marginTop
      },
      elements
    };
  }

  private toStoredLayout(value: unknown): Pick<ReportLayout, "bands" | "componentGroups"> {
    const candidate = this.readObject(value);
    const componentGroups = this.normalizeComponentGroups(candidate?.componentGroups);
    if (Array.isArray(candidate?.bands)) {
      return {
        bands: candidate.bands.map((band, index) => this.normalizeBand(band, index)),
        componentGroups
      };
    }

    if (Array.isArray(candidate?.elements)) {
      const legacyElements = candidate.elements as unknown[];
      return {
        bands: DEFAULT_REPORT_BANDS.map((band) => ({
          ...band,
          components: band.type === "detail" ? legacyElements.map((element) => this.legacyElementToComponent(element)) : []
        })),
        componentGroups: []
      };
    }

    return this.defaultStoredLayout();
  }

  private defaultStoredLayout(): Pick<ReportLayout, "bands" | "componentGroups"> {
    return {
      bands: DEFAULT_REPORT_BANDS.map((band) => ({
        ...band,
        components: []
      })),
      componentGroups: []
    };
  }

  private normalizeComponentGroups(value: unknown): ReportComponentGroupDefinition[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item, index) => {
        const group = this.readObject(item);
        if (!group) return [];
        const componentIds = Array.isArray(group.componentIds)
          ? [...new Set(group.componentIds.filter((id): id is string => typeof id === "string" && id.length > 0))]
          : [];
        if (componentIds.length < 2) return [];
        const zIndex = Number(group.zIndex);
        const normalized: ReportComponentGroupDefinition = {
          id: String(group.id ?? randomUUID()),
          name: String(group.name ?? `Group ${index + 1}`),
          bandId: String(group.bandId ?? ""),
          componentIds,
          locked: Boolean(group.locked ?? false),
          visible: group.visible === undefined ? true : Boolean(group.visible)
        };
        if (Number.isFinite(zIndex)) normalized.zIndex = zIndex;
        return [normalized];
      });
  }

  private normalizeBand(value: unknown, index: number): ReportBandDefinition {
    const band = this.readObject(value);
    const fallback = DEFAULT_REPORT_BANDS[index] ?? DEFAULT_REPORT_BANDS[0];
    const components = Array.isArray(band?.components) ? band.components : [];
    return {
      id: String(band?.id ?? fallback.id),
      type: (band?.type ?? fallback.type) as ReportBandDefinition["type"],
      height: Number(band?.height ?? fallback.height),
      enabled: band?.enabled === undefined ? true : Boolean(band.enabled),
      ...(typeof band?.backgroundColor === "string" ? { backgroundColor: band.backgroundColor } : {}),
      splitType: "Stretch",
      ...(typeof band?.printWhenExpression === "string" || band?.printWhenExpression === null
        ? { printWhenExpression: band.printWhenExpression }
        : {}),
      components: components.map((component) => this.normalizeComponent(component))
    };
  }

  private normalizeComponent(value: unknown): ReportComponentDefinition {
    const component = this.readObject(value);
    if (!component) {
      return this.legacyElementToComponent({});
    }

    if (this.isReportComponentType(component.type)) {
      const props = this.readObject(component.props) ?? {};
      const legacyPrintWhenExpression = typeof props.printWhenExpression === "string" ? props.printWhenExpression : undefined;
      const positionType = props.positionType === "Fix Relative to Bottom" ? "Fix Relative to Bottom" : "Fix Relative to Top";
      const stretchType = props.stretchType === "Relative to Band Height" ? "Relative to Band Height" : "No Stretch";
      const normalizedProps: JsonObject = { ...props, positionType, stretchType };
      const style = this.readObject(component.style) ?? {};

      if (component.type === "image") {
        normalizedProps.objectFit = ["contain", "cover", "fill", "none"].includes(String(props.objectFit)) ? props.objectFit : "contain";
        normalizedProps.horizontalAlign = ["left", "center", "right"].includes(String(props.horizontalAlign)) ? props.horizontalAlign : "center";
        normalizedProps.verticalAlign = ["top", "middle", "bottom"].includes(String(props.verticalAlign)) ? props.verticalAlign : "middle";
      }
      if (component.type === "line") {
        normalizedProps.orientation = props.orientation === "vertical" ? "vertical" : "horizontal";
        style.borderWidth = Math.max(1, Number(style.borderWidth) || 1);
        style.borderStyle = ["solid", "dashed", "dotted"].includes(String(style.borderStyle)) ? style.borderStyle : "solid";
      }
      if (component.type === "table") {
        normalizedProps.repeatHeaderOnPage = false;
      }
      return {
        id: String(component.id ?? randomUUID()),
        type: component.type,
        x: Number(component.x ?? 0),
        y: Number(component.y ?? 0),
        width: Number(component.width ?? 120),
        height: Number(component.height ?? 32),
        zIndex: Number(component.zIndex ?? 1),
        ...(typeof component.printWhenExpression === "string" || component.printWhenExpression === null
          ? { printWhenExpression: component.printWhenExpression }
          : legacyPrintWhenExpression !== undefined
            ? { printWhenExpression: legacyPrintWhenExpression }
            : {}),
        locked: Boolean(component.locked ?? false),
        visible: component.visible === undefined ? true : Boolean(component.visible),
        style,
        props: normalizedProps
      };
    }

    return this.legacyElementToComponent(component);
  }

  private legacyElementToComponent(value: unknown): ReportComponentDefinition {
    const element = this.readObject(value) ?? {};
    const legacyType = String(element.type ?? "text") as ReportLayoutElementType;
    const componentTypeByLegacyType: Record<ReportLayoutElementType, ReportComponentType> = {
      text: "staticText",
      field: "fieldText",
      parameter: "parameterText",
      variable: "variableText"
    };

    return {
      id: String(element.id ?? randomUUID()),
      type: componentTypeByLegacyType[legacyType] ?? "staticText",
      x: Number(element.x ?? 0),
      y: Number(element.y ?? 0),
      width: Number(element.width ?? 120),
      height: Number(element.height ?? 32),
      zIndex: Number(element.zIndex ?? 1),
      locked: Boolean(element.locked ?? false),
      visible: element.visible === undefined ? true : Boolean(element.visible),
      style: this.readObject(element.style) ?? {},
      props: {
        ...(element.content !== undefined ? { content: element.content } : {}),
        ...(element.fieldName !== undefined ? { fieldName: element.fieldName } : {}),
        ...(element.parameterName !== undefined ? { parameterName: element.parameterName } : {}),
        ...(element.variableName !== undefined ? { variableName: element.variableName } : {})
      }
    };
  }

  private componentToLegacyElement(component: ReportComponentDefinition): ReportLayoutElement {
    const legacyTypeByComponentType: Partial<Record<ReportComponentType, ReportLayoutElementType>> = {
      staticText: "text",
      fieldText: "field",
      parameterText: "parameter",
      variableText: "variable"
    };

    return {
      id: component.id,
      type: legacyTypeByComponentType[component.type] ?? "text",
      x: component.x,
      y: component.y,
      width: component.width,
      height: component.height,
      content: typeof component.props.content === "string" ? component.props.content : undefined,
      fieldName: typeof component.props.fieldName === "string" ? component.props.fieldName : undefined,
      parameterName: typeof component.props.parameterName === "string" ? component.props.parameterName : undefined,
      variableName: typeof component.props.variableName === "string" ? component.props.variableName : undefined,
      style: component.style as ReportLayoutElement["style"]
    };
  }

  private isReportComponentType(value: unknown): value is ReportComponentType {
    return (
      value === "staticText" ||
      value === "richText" ||
      value === "fieldText" ||
      value === "parameterText" ||
      value === "variableText" ||
      value === "pageNumber" ||
      value === "dateTime" ||
      value === "image" ||
      value === "line" ||
      value === "rectangle" ||
      value === "table" ||
      value === "barcode" ||
      value === "list" ||
      value === "subreport" ||
      value === "chart"
    );
  }

  private isPageSize(value: unknown): value is ReportPageSize {
    return value === "A3" || value === "A4" || value === "A5" || value === "LETTER" || value === "LEGAL" || value === "CUSTOM";
  }

  private readObject(value: unknown): Record<string, unknown> | null {
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  }

  private toInputJson(value: unknown): Prisma.InputJsonValue {
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }
}
