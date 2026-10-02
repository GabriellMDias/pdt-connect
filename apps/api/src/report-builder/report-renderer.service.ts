import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import sanitizeHtml from "sanitize-html";
import type { RenderBlock } from "./report-calculation.service";
import {
  ReportExpressionService,
  type ReportExpressionContext,
} from "./report-expression.service";
import type {
  ReportBandDefinition,
  ReportComponentDefinition,
  ReportFieldDefinition,
  ReportGroupDefinition,
  ReportLayoutDefinition,
  ReportPageConfig,
  ReportRow,
  ReportValue,
  ReportVariableDefinition,
} from "./report-layout.types";

export type RenderReportInput = {
  reportName: string;
  pageConfig: ReportPageConfig;
  layout: ReportLayoutDefinition;
  fields: ReportFieldDefinition[];
  parameters: Record<string, unknown>;
  variableDefinitions: ReportVariableDefinition[];
  reportVariables: Record<string, ReportValue>;
  groups: ReportGroupDefinition[];
  rows: ReportRow[];
  blocks: RenderBlock[];
};

export type RenderedReport = {
  html: string;
  pageCount: number;
  pageConfig: ReportPageConfig;
};

type RenderPage = { blocks: RenderBlock[]; hasData: boolean };

@Injectable()
export class ReportRendererService {
  constructor(
    private readonly expressions: ReportExpressionService,
    private readonly config?: ConfigService,
  ) {}

  render(input: RenderReportInput): RenderedReport {
    const imageHosts = parseAllowedImageHosts(
      this.config?.get<string>("REPORT_IMAGE_HTTPS_HOSTS"),
    );
    const bands = new Map(
      input.layout.bands.map((band) => [band.type, band] as const),
    );
    const detail = bands.get("detail");
    if (!detail) throw new BadRequestException("A Detail Band é obrigatória.");
    const baseVariables = input.reportVariables;
    const standardBlocks: RenderBlock[] = [];
    const title = bands.get("title");
    const summary = bands.get("summary");
    if (title)
      standardBlocks.push({
        band: title,
        rows: input.rows,
        variables: baseVariables,
      });
    standardBlocks.push(...input.blocks);
    if (!input.rows.length) {
      const context = this.context(input, { variables: baseVariables }, 1, 1);
      const fixedHeight = ["pageHeader", "pageFooter"].reduce(
        (height, type) => {
          const band = bands.get(type);
          return (
            height +
            (band && this.shouldRenderBand(band, context)
              ? bandHeight(band)
              : 0)
          );
        },
        0,
      );
      const height = Math.min(
        48,
        Math.max(
          1,
          input.pageConfig.heightPx -
            input.pageConfig.marginTop -
            input.pageConfig.marginBottom -
            fixedHeight,
        ),
      );
      standardBlocks.push({
        band: {
          id: "report-no-data",
          type: "noData",
          height,
          components: [
            {
              id: "report-no-data-message",
              type: "staticText",
              x: 0,
              y: 0,
              width:
                input.pageConfig.widthPx -
                input.pageConfig.marginLeft -
                input.pageConfig.marginRight,
              height,
              zIndex: 0,
              props: { content: "Nenhum registro encontrado." },
              style: {
                fontSize: 14,
                color: "#64748b",
                textAlign: "center",
                verticalAlign: "middle",
              },
            },
          ],
        },
        rows: [],
        variables: baseVariables,
      });
    }
    if (summary)
      standardBlocks.push({
        band: summary,
        rows: input.rows,
        variables: baseVariables,
      });
    const visibleBlocks = standardBlocks.filter((block) =>
      this.shouldRenderBand(block.band, this.context(input, block, 1, 1)),
    );
    const pages = this.paginate(visibleBlocks, input, bands);
    const maxPages = boundedNumber(
      this.config?.get<number | string>("REPORT_MAX_RENDERED_PAGES"),
      500,
      1,
      2_000,
    );
    if (pages.length > maxPages)
      throw new BadRequestException(
        `O relatório excede o limite de ${maxPages} páginas renderizadas. Restrinja os parâmetros ou a consulta.`,
      );
    const generatedAt = new Date();
    const html = this.documentHtml(
      input,
      bands,
      pages,
      generatedAt,
      imageHosts,
    );
    return { html, pageCount: pages.length, pageConfig: input.pageConfig };
  }

  private paginate(
    blocks: RenderBlock[],
    input: RenderReportInput,
    bands: Map<string, ReportBandDefinition>,
  ): RenderPage[] {
    const page = input.pageConfig;
    if (
      ![
        page.widthPx,
        page.heightPx,
        page.marginTop,
        page.marginRight,
        page.marginBottom,
        page.marginLeft,
      ].every(
        (value) =>
          typeof value === "number" && Number.isFinite(value) && value >= 0,
      ) ||
      page.widthPx <= page.marginLeft + page.marginRight
    )
      throw new BadRequestException(
        "As dimensões ou margens da página são inválidas.",
      );
    const contentHeight = page.heightPx - page.marginTop - page.marginBottom;
    if (contentHeight <= 0)
      throw new BadRequestException(
        "As margens não deixam área útil na página.",
      );
    const fixedContext = this.context(
      input,
      { variables: input.reportVariables },
      1,
      1,
    );
    const visibleHeight = (type: string) => {
      const band = bands.get(type);
      return band && this.shouldRenderBand(band, fixedContext)
        ? bandHeight(band)
        : 0;
    };
    const baseCapacity =
      contentHeight - visibleHeight("pageHeader") - visibleHeight("pageFooter");
    const columnHeight =
      visibleHeight("columnHeader") + visibleHeight("columnFooter");
    const capacity = (hasData: boolean) =>
      baseCapacity - (hasData ? columnHeight : 0);
    if (baseCapacity <= 0)
      throw new BadRequestException(
        "Page Header/Footer e Column Header/Footer ocupam toda a página.",
      );
    const pages: RenderPage[] = [];
    let current: RenderPage = { blocks: [], hasData: false };
    let used = 0;
    const flush = () => {
      if (current.blocks.length || pages.length === 0) pages.push(current);
      current = { blocks: [], hasData: false };
      used = 0;
    };
    for (const block of blocks) {
      const height = Math.max(0, finite(block.band.height));
      const blockHasData = isDataBand(block.band.type);
      if (
        current.blocks.length > 0 &&
        used + height > capacity(current.hasData || blockHasData)
      )
        flush();
      const bodyCapacity = capacity(current.hasData || blockHasData);
      if (height > bodyCapacity)
        throw new BadRequestException(
          `A Band ${block.band.id || block.band.type} (${height}px) não cabe na área útil (${bodyCapacity}px). O splitType suportado não divide componentes absolutos.`,
        );
      current.blocks.push(block);
      current.hasData ||= blockHasData;
      used += height;
    }
    if (current.blocks.length || pages.length === 0) flush();
    return pages;
  }

  private documentHtml(
    input: RenderReportInput,
    bands: Map<string, ReportBandDefinition>,
    pages: RenderPage[],
    generatedAt: Date,
    imageHosts: readonly string[],
  ) {
    const page = input.pageConfig;
    const contentWidth = page.widthPx - page.marginLeft - page.marginRight;
    const contentHeight = page.heightPx - page.marginTop - page.marginBottom;
    const body = pages
      .map((renderPage, index) => {
        const pageNumber = index + 1;
        const fixedContext = this.context(
          input,
          {
            row: undefined,
            variables: input.reportVariables,
          },
          pageNumber,
          pages.length,
          generatedAt,
        );
        const pageHeader = this.renderBand(
          bands.get("pageHeader"),
          fixedContext,
          input.fields,
          input.rows,
          "",
          imageHosts,
        );
        const columnHeader = renderPage.hasData
          ? this.renderBand(
              bands.get("columnHeader"),
              fixedContext,
              input.fields,
              input.rows,
              "",
              imageHosts,
            )
          : "";
        const columnFooter = renderPage.hasData
          ? this.renderBand(
              bands.get("columnFooter"),
              fixedContext,
              input.fields,
              input.rows,
              "",
              imageHosts,
            )
          : "";
        const pageFooter = this.renderBand(
          bands.get("pageFooter"),
          fixedContext,
          input.fields,
          input.rows,
          "report-page-footer",
          imageHosts,
        );
        const blocks = renderPage.blocks
          .map((block) =>
            this.renderBand(
              block.band,
              this.context(input, block, pageNumber, pages.length, generatedAt),
              input.fields,
              block.rows,
              "",
              imageHosts,
            ),
          )
          .join("");
        return `<section class="report-page" data-page="${pageNumber}">
          <div class="report-content">
            ${pageHeader}${columnHeader}${blocks}${columnFooter}
          </div>
          ${pageFooter}
        </section>`;
      })
      .join("");
    return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:${imageHosts.map((host) => ` https://${escapeAttribute(host)}`).join("")}; style-src 'unsafe-inline'; script-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(input.reportName)}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; color: #17201c; background: #e5e7eb; font-family: Arial, sans-serif; }
    body { padding: 24px 0; }
    .report-page { position: relative; width: ${finite(page.widthPx)}px; height: ${finite(page.heightPx)}px; margin: 0 auto 24px; overflow: hidden; background: #fff; box-shadow: 0 12px 32px rgba(0,0,0,.16); break-after: page; page-break-after: always; }
    .report-page:last-child { break-after: auto; page-break-after: auto; }
    .report-content { position: absolute; left: ${finite(page.marginLeft)}px; top: ${finite(page.marginTop)}px; width: ${finite(contentWidth)}px; height: ${finite(contentHeight)}px; }
    .report-band { position: relative; width: 100%; overflow: hidden; }
    .report-page-footer { position: absolute !important; left: ${finite(page.marginLeft)}px; bottom: ${finite(page.marginBottom)}px; width: ${finite(contentWidth)}px; }
    .report-component { position: absolute; white-space: pre-wrap; overflow-wrap: anywhere; }
    .report-component > .report-text { width: 100%; min-width: 0; }
    .report-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .report-table th, .report-table td { overflow: hidden; border: 1px solid #cbd5e1; padding: 3px 5px; text-overflow: ellipsis; white-space: nowrap; }
    .report-image { display: block; width: 100%; height: 100%; }
    .report-placeholder { display: grid; width: 100%; height: 100%; place-items: center; border: 1px dashed #94a3b8; color: #64748b; background: #f8fafc; font-size: 10px; text-align: center; }
    @media print { body { padding: 0; background: #fff; } .report-page { margin: 0; box-shadow: none; } }
  </style>
</head>
<body>${body}</body>
</html>`;
  }

  private renderBand(
    band: ReportBandDefinition | undefined,
    context: ReportExpressionContext,
    fields: ReportFieldDefinition[],
    rows: ReportRow[],
    extraClass = "",
    imageHosts: readonly string[] = [],
  ) {
    if (!band || !this.shouldRenderBand(band, context)) return "";
    const components = [...(band.components ?? [])]
      .sort((left, right) => finite(left.zIndex) - finite(right.zIndex))
      .map((component) =>
        this.renderComponent(component, context, fields, rows, imageHosts),
      )
      .join("");
    return `<div class="report-band ${extraClass}" data-band="${escapeAttribute(band.type)}" style="height:${finite(band.height)}px;background:${safeColor(band.backgroundColor, "transparent")}">${components}</div>`;
  }

  private renderComponent(
    component: ReportComponentDefinition,
    context: ReportExpressionContext,
    fields: ReportFieldDefinition[],
    rows: ReportRow[],
    imageHosts: readonly string[],
  ) {
    if (component.visible === false) return "";
    if (!this.expressions.printWhen(component.printWhenExpression, context))
      return "";
    const props = component.props ?? {};
    const style = component.style ?? {};
    const expression =
      props.expression ?? props.content ?? defaultExpression(component.type);
    const raw = this.expressions.evaluate(expression, context);
    const field = expressionField(expression, fields);
    const formatted = this.expressions.format(
      raw,
      stringValue(props.format ?? props.pattern),
      field,
    );
    const blank = raw === null || raw === undefined || formatted.trim() === "";
    if (props.removeLineWhenBlank === true && blank) return "";
    const text = props.blankWhenNull === true && raw == null ? "" : formatted;
    const css = componentCss(component, style, props);
    let content: string;
    switch (component.type) {
      case "richText":
        content = sanitizeRichText(
          this.expressions.evaluateRichText(props.content ?? "", context),
        );
        break;
      case "image": {
        const source = sanitizeImageUrl(
          String(this.expressions.evaluate(props.src ?? expression, context)),
          imageHosts,
        );
        content = source
          ? `<img class="report-image" src="${escapeAttribute(source)}" alt="${escapeAttribute(String(props.alt ?? ""))}" style="object-fit:${allowed(String(props.objectFit ?? "contain"), ["contain", "cover", "fill", "none", "scale-down"], "contain")}" />`
          : `<div class="report-placeholder">Imagem indisponível</div>`;
        break;
      }
      case "line":
        content = `<div style="position:absolute;left:0;right:0;top:50%;border-top:${Math.max(1, finite(style.borderWidth ?? 1))}px ${borderStyle(style.borderStyle)} ${safeColor(style.borderColor, "#17201c")}"></div>`;
        break;
      case "rectangle":
        content = "";
        break;
      case "table":
        content = this.renderTable(props, rows, fields);
        break;
      case "barcode":
      case "chart":
        content = `<div class="report-placeholder">${component.type === "barcode" ? "Barcode" : "Chart"} - placeholder sem renderer</div>`;
        break;
      default:
        content = `<div class="report-text">${escapeHtml(text)}</div>`;
    }
    return `<div class="report-component" data-component="${escapeAttribute(component.type)}" style="${css}">${content}</div>`;
  }

  private renderTable(
    props: Record<string, unknown>,
    rows: ReportRow[],
    fields: ReportFieldDefinition[],
  ) {
    const maxRows = boundedNumber(
      this.config?.get<number | string>("REPORT_TABLE_MAX_ROWS"),
      1_000,
      1,
      5_000,
    );
    if (rows.length > maxRows)
      throw new BadRequestException(
        `O componente Table excede o limite de ${maxRows} linhas. Restrinja os parâmetros ou a consulta.`,
      );
    const configured = Array.isArray(props.columns)
      ? props.columns.filter(isColumn)
      : fields
          .filter((field) => field.visible !== false)
          .slice(0, 6)
          .map((field) => ({ field: field.name, label: field.label }));
    if (!configured.length)
      return `<div class="report-placeholder">Tabela sem Fields configurados</div>`;
    const head = configured
      .map(
        (column) =>
          `<th>${escapeHtml(String(column.label || column.field))}</th>`,
      )
      .join("");
    const body = rows
      .map(
        (row) =>
          `<tr>${configured
            .map((column) => {
              const field = fields.find((item) => item.name === column.field);
              return `<td>${escapeHtml(this.expressions.format(row[column.field], column.format, field))}</td>`;
            })
            .join("")}</tr>`,
      )
      .join("");
    return `<table class="report-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }

  private shouldRenderBand(
    band: ReportBandDefinition,
    context: ReportExpressionContext,
  ) {
    return (
      band.enabled !== false &&
      this.expressions.printWhen(band.printWhenExpression, context)
    );
  }

  private context(
    input: RenderReportInput,
    block: Pick<RenderBlock, "row" | "variables">,
    pageNumber: number,
    totalPages: number,
    generatedAt = new Date(0),
  ): ReportExpressionContext {
    return {
      fields: block.row ?? {},
      parameters: input.parameters,
      variables: block.variables,
      pageNumber,
      totalPages,
      generatedAt,
    };
  }
}

function componentCss(
  component: ReportComponentDefinition,
  style: Record<string, unknown>,
  props: Record<string, unknown>,
) {
  const mode = String(style.mode ?? props.mode ?? "Transparent").toLowerCase();
  const background =
    mode === "opaque"
      ? safeColor(style.backgroundColor, "#ffffff")
      : "transparent";
  const textDecoration = allowed(
    String(style.textDecoration ?? "none"),
    ["none", "underline", "line-through", "underline line-through"],
    "none",
  );
  return [
    `left:${finite(component.x)}px`,
    `top:${finite(component.y)}px`,
    `width:${Math.max(0, finite(component.width))}px`,
    `height:${Math.max(0, finite(component.height))}px`,
    `z-index:${Math.trunc(finite(component.zIndex))}`,
    `font-family:${fontFamily(style.fontFamily)}`,
    `font-size:${Math.max(1, finite(style.fontSize ?? 12))}px`,
    `font-weight:${allowed(String(style.fontWeight ?? "normal"), ["normal", "bold", "400", "500", "600", "700"], "normal")}`,
    `font-style:${allowed(String(style.fontStyle ?? "normal"), ["normal", "italic"], "normal")}`,
    `text-decoration:${textDecoration}`,
    `color:${safeColor(style.color, "#17201c")}`,
    `background:${background}`,
    `text-align:${allowed(String(style.textAlign ?? "left"), ["left", "center", "right", "justify"], "left")}`,
    `display:flex`,
    `align-items:${verticalAlign(style.verticalAlign)}`,
    `justify-content:${horizontalAlign(style.textAlign)}`,
    `padding:${Math.max(0, finite(style.padding ?? 0))}px`,
    `border-width:${Math.max(0, finite(style.borderWidth ?? 0))}px`,
    `border-style:${borderStyle(style.borderStyle)}`,
    `border-color:${safeColor(style.borderColor, "#647067")}`,
    `overflow:${allowed(String(style.overflow ?? "hidden"), ["hidden", "visible", "auto"], "hidden")}`,
    `line-height:${lineHeight(style.lineHeight)}`,
    `letter-spacing:${finite(style.letterSpacing ?? 0)}px`,
  ].join(";");
}

function sanitizeRichText(value: string) {
  return sanitizeHtml(value, {
    allowedTags: [
      "b",
      "strong",
      "i",
      "em",
      "u",
      "s",
      "br",
      "p",
      "span",
      "ul",
      "ol",
      "li",
      "sub",
      "sup",
    ],
    allowedAttributes: {},
    disallowedTagsMode: "discard",
  });
}

export function sanitizeImageUrl(
  value: string,
  allowedHttpsHosts: readonly string[] = [],
) {
  const trimmed = value.trim();
  if (
    /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(trimmed)
  )
    return trimmed;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" &&
      allowedHttpsHosts.includes(normalizeHostname(url.hostname)) &&
      !isPrivateImageHost(url.hostname)
      ? url.toString()
      : "";
  } catch {
    return "";
  }
}

export function parseAllowedImageHosts(value: string | undefined) {
  return [
    ...new Set(
      String(value ?? "")
        .split(",")
        .map(normalizeHostname)
        .filter(
          (host) =>
            /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(
              host,
            ) && !isPrivateImageHost(host),
        ),
    ),
  ];
}

function normalizeHostname(value: string) {
  return value.trim().toLowerCase().replace(/\.$/, "");
}

function isPrivateImageHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "::1" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local")
  )
    return true;
  if (host.includes(":")) return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return false;
  const octets = ipv4.slice(1).map(Number);
  if (octets.some((part) => part > 255)) return true;
  return (
    octets[0] === 10 ||
    octets[0] === 127 ||
    (octets[0] === 169 && octets[1] === 254) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168)
  );
}

function defaultExpression(type: ReportComponentDefinition["type"]) {
  if (type === "pageNumber") return "$PAGE_NUMBER / $TOTAL_PAGES";
  if (type === "dateTime") return "$NOW";
  return "";
}

function expressionField(expression: unknown, fields: ReportFieldDefinition[]) {
  const match = /^\$F\{([^}]+)\}$/.exec(String(expression ?? "").trim());
  return match
    ? fields.find((field) => field.name === match[1].trim())
    : undefined;
}

function bandHeight(band?: ReportBandDefinition) {
  return band?.enabled === false ? 0 : Math.max(0, finite(band?.height ?? 0));
}

function isDataBand(type: string) {
  return (
    type === "detail" ||
    type.startsWith("groupHeader:") ||
    type.startsWith("groupFooter:")
  );
}

function finite(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function safeColor(value: unknown, fallback: string) {
  const color = String(value ?? "").trim();
  return /^(?:transparent|#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\))$/i.test(
    color,
  )
    ? color
    : fallback;
}

function fontFamily(value: unknown) {
  const family = allowed(
    String(value ?? "Arial"),
    ["Arial", "Verdana", "Tahoma", "Times New Roman", "Courier New", "Georgia"],
    "Arial",
  ).replaceAll("'", "");
  return family.includes(" ") ? `'${family}'` : family;
}

function borderStyle(value: unknown) {
  return allowed(
    String(value ?? "solid"),
    ["none", "solid", "dashed", "dotted", "double"],
    "solid",
  );
}

function verticalAlign(value: unknown) {
  if (value === "top") return "flex-start";
  if (value === "bottom") return "flex-end";
  return "center";
}

function horizontalAlign(value: unknown) {
  if (value === "center") return "center";
  if (value === "right") return "flex-end";
  return "flex-start";
}

function lineHeight(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? String(number) : "normal";
}

function allowed<T extends string>(value: string, values: T[], fallback: T): T {
  return values.includes(value as T) ? (value as T) : fallback;
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value: unknown) {
  return escapeHtml(value).replaceAll("`", "&#96;");
}

function stringValue(value: unknown) {
  return value === null || value === undefined ? undefined : String(value);
}

function isColumn(
  value: unknown,
): value is { field: string; label?: string; format?: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { field?: unknown }).field === "string"
  );
}

function boundedNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
) {
  const number = Number(value ?? fallback);
  return Math.min(
    Math.max(Number.isFinite(number) ? Math.trunc(number) : fallback, min),
    max,
  );
}
