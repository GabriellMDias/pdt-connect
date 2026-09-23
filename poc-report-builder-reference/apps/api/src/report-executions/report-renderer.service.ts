import { Injectable } from "@nestjs/common";
import type {
  JsonObject,
  PrimitiveValue,
  ReportBandDefinition,
  ReportBandType,
  ReportComponentDefinition,
  ReportField,
  ReportGroup,
  ReportLayout,
  ReportPageConfig,
  ReportVariable
} from "@poc-report-builder/shared";
import {
  evaluatePrintWhenExpression,
  PrintWhenExpressionError,
  sanitizeReportImageUrl
} from "@poc-report-builder/shared";

type ReportRow = Record<string, unknown>;

interface RenderReportInput {
  reportName: string;
  layout: ReportLayout;
  fields: ReportField[];
  parameters: Record<string, unknown>;
  variables: Record<string, PrimitiveValue>;
  variableDefinitions: ReportVariable[];
  groups: ReportGroup[];
  rows: ReportRow[];
}

interface RenderContext {
  row?: ReportRow;
  rows: ReportRow[];
  fieldsByName: Map<string, ReportField>;
  parameters: Record<string, unknown>;
  variables: Record<string, PrimitiveValue>;
  reportVariables: Record<string, PrimitiveValue>;
  bandType: ReportBandType;
  pageNumber: number;
  totalPages: number;
  generatedAt: Date;
}

interface RenderBlock {
  bandId: string;
  bandType: ReportBandType;
  row?: ReportRow;
  rows: ReportRow[];
  variables: Record<string, PrimitiveValue>;
}

interface RenderPage {
  includeTitle: boolean;
  includeSummary: boolean;
  blocks: RenderBlock[];
}

@Injectable()
export class ReportRendererService {
  render(input: RenderReportInput): string {
    const pageConfig = input.layout.pageConfig;
    const groups = input.groups.filter((group) => group.enabled !== false && group.name && group.fieldName);
    const bands = this.normalizeBands(input.layout.bands, groups);
    const blocks = this.buildBlocks(input.rows, groups, input.variableDefinitions);
    const fieldsByName = new Map(input.fields.map((field) => [field.name, field]));
    const generatedAt = new Date();
    const baseContext: RenderContext = {
      rows: input.rows,
      fieldsByName,
      parameters: input.parameters,
      variables: input.variables,
      reportVariables: input.variables,
      bandType: "detail",
      pageNumber: 0,
      totalPages: 0,
      generatedAt
    };
    const pages = this.paginateBlocks(blocks, pageConfig, bands, baseContext);

    return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src http: https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'; script-src 'none'" />
    <title>${this.escapeHtml(input.reportName)}</title>
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; background: #e5eaf0; color: #172033; font-family: Inter, Arial, sans-serif; }
      body { padding: 24px 0; }
      .report-page {
        position: relative;
        width: ${pageConfig.widthPx}px;
        height: ${pageConfig.heightPx}px;
        margin: 0 auto 24px;
        overflow: hidden;
        background: #ffffff;
        box-shadow: 0 14px 38px rgba(23, 32, 51, 0.18);
        page-break-after: always;
      }
      .report-content {
        position: absolute;
        left: ${pageConfig.marginLeft}px;
        top: ${pageConfig.marginTop}px;
        width: ${this.contentWidth(pageConfig)}px;
      }
      .report-band {
        position: relative;
        width: 100%;
        overflow: hidden;
      }
      .report-page-footer {
        position: absolute;
        left: ${pageConfig.marginLeft}px;
        bottom: ${pageConfig.marginBottom}px;
        width: ${this.contentWidth(pageConfig)}px;
      }
      .report-component {
        position: absolute;
        overflow: hidden;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .report-text {
        width: 100%;
        min-width: 0;
        overflow: hidden;
        white-space: inherit;
        text-overflow: inherit;
      }
      .report-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        font-size: inherit;
      }
      .report-table th,
      .report-table td {
        overflow: hidden;
        padding: 0;
        text-overflow: ellipsis;
        vertical-align: top;
      }
      .report-table-cell {
        width: 100%;
        padding: 3px 5px;
        text-overflow: ellipsis;
      }
      .report-table th { font-weight: 700; }
      .report-list { width: 100%; margin: 0; padding: 0; list-style-position: inside; }
      .report-image-frame {
        position: relative;
        display: flex;
        width: 100%;
        height: 100%;
        overflow: hidden;
      }
      .report-image-placeholder {
        display: grid;
        width: 100%;
        height: 100%;
        place-items: center;
        border: 1px dashed #94a3b8;
        color: #64748b;
        font-size: 11px;
        text-align: center;
      }
      .report-placeholder {
        width: 100%;
        height: 100%;
        display: grid;
        place-items: center;
        border: 1px dashed #94a3b8;
        background: #f8fafc;
        color: #475569;
        text-align: center;
      }
      @media print {
        body { padding: 0; background: #ffffff; }
        .report-page { margin: 0; box-shadow: none; }
      }
    </style>
  </head>
  <body>
    ${pages
      .map((page, pageIndex) =>
        this.renderPage(page, bands, pageConfig, {
          rows: input.rows,
          fieldsByName,
          parameters: input.parameters,
          variables: input.variables,
          reportVariables: input.variables,
          bandType: "detail",
          pageNumber: pageIndex + 1,
          totalPages: pages.length,
          generatedAt
        })
      )
      .join("")}
  </body>
</html>`;
  }

  private renderPage(
    page: RenderPage,
    bands: Map<string, ReportBandDefinition>,
    pageConfig: ReportPageConfig,
    baseContext: Omit<RenderContext, "bandType" | "row"> & { bandType: ReportBandType; row?: ReportRow }
  ): string {
    const pageHeader = bands.get("pageHeader");
    const columnHeader = bands.get("columnHeader");
    const columnFooter = bands.get("columnFooter");
    const pageFooter = bands.get("pageFooter");

    const hasBlocks = page.blocks.length > 0;
    const shouldRenderColumnBands = hasBlocks;
    const contentBands = [
      page.includeTitle ? this.renderBand(bands.get("title"), { ...baseContext, bandType: "title" }) : "",
      this.renderBand(pageHeader, { ...baseContext, bandType: "pageHeader" }),
      shouldRenderColumnBands ? this.renderBand(columnHeader, { ...baseContext, bandType: "columnHeader" }) : "",
      page.blocks
        .map((block) =>
          this.renderBand(bands.get(block.bandId), {
            ...baseContext,
            row: block.row,
            rows: block.rows,
            variables: { ...baseContext.variables, ...block.variables },
            bandType: block.bandType
          })
        )
        .join(""),
      shouldRenderColumnBands ? this.renderBand(columnFooter, { ...baseContext, bandType: "columnFooter" }) : "",
      page.includeSummary ? this.renderBand(bands.get("summary"), { ...baseContext, bandType: "summary" }) : ""
    ].join("");

    return `<section class="report-page" style="width:${pageConfig.widthPx}px;height:${pageConfig.heightPx}px;">
      <div class="report-content">${contentBands}</div>
      <div class="report-page-footer">${this.renderBand(pageFooter, { ...baseContext, bandType: "pageFooter" })}</div>
    </section>`;
  }

  private renderBand(band: ReportBandDefinition | undefined, context: RenderContext): string {
    if (!band || band.enabled === false || band.height <= 0) {
      return "";
    }
    if (!this.shouldRenderBand(band, context)) {
      return "";
    }

    const backgroundColor = this.safeCssValue(this.stringProp(band as unknown as JsonObject, "backgroundColor"), "transparent");
    return `<section class="report-band report-band-${this.safeClassName(band.id || band.type)}" style="height:${this.safeNumber(band.height, 0)}px;background:${backgroundColor};">
      ${band.components.map((component) => this.renderComponent(component, context)).join("")}
    </section>`;
  }

  private renderComponent(component: ReportComponentDefinition, context: RenderContext): string {
    if (component.visible === false) {
      return "";
    }
    if (!this.shouldRenderComponent(component, context)) {
      return "";
    }

    if (component.type === "line") {
      return this.renderLine(component);
    }

    if (component.type === "image") {
      return this.renderImage(component);
    }

    if (component.type === "table") {
      return this.renderTable(component, context);
    }

    if (component.type === "richText") {
      return this.renderRichText(component, context);
    }

    if (component.type === "list") {
      return this.renderList(component, context);
    }

    if (component.type === "barcode") {
      return this.renderBarcodePlaceholder(component, context);
    }

    if (component.type === "subreport") {
      return this.renderPlaceholder(component, this.stringProp(component.props, "label") || "Subreport", "Subreport Placeholder");
    }

    if (component.type === "chart") {
      return this.renderPlaceholder(component, this.stringProp(component.props, "title") || "Chart", "Chart Placeholder");
    }

    const style = this.componentStyle(component);

    if (component.type === "rectangle") {
      return `<div class="report-component" style="${style}"></div>`;
    }

    const text = this.resolveComponentText(component, context);
    if (this.booleanProp(component.props, "removeLineWhenBlank", false) && text.trim() === "") {
      return "";
    }
    if (this.booleanProp(component.props, "blankWhenNull", false) && text === "") {
      return `<div class="report-component" style="${style}"></div>`;
    }
    return `<div class="report-component" style="${style}"><span class="report-text">${this.escapeHtml(text)}</span></div>`;
  }

  private renderRichText(component: ReportComponentDefinition, context: RenderContext): string {
    const source = this.stringProp(component.props, "html") || this.stringProp(component.props, "text");
    const markup = this.allowedValue(this.stringProp(component.style, "markup"), ["none", "html"], "html");
    const content =
      markup === "html"
        ? this.replaceExpressionsForHtml(this.sanitizeRichText(source), context)
        : this.escapeHtml(this.replaceExpressions(source, context));

    if (this.booleanProp(component.props, "removeLineWhenBlank", false) && this.isRenderedContentBlank(content)) {
      return "";
    }

    return `<div class="report-component" style="${this.componentStyle(component)}"><div class="report-text">${content}</div></div>`;
  }

  private renderList(component: ReportComponentDefinition, context: RenderContext): string {
    const template = this.stringProp(component.props, "itemTemplate") || "$F{campo}";
    const rows = context.bandType === "detail" && context.row ? [context.row] : context.rows;
    const showBullets = this.booleanProp(component.props, "showBullets", true);
    const itemGap = Math.max(0, this.numberProp(component.props, "itemGap", 4));
    const tag = showBullets ? "ul" : "div";
    const items = rows
      .map((row) => {
        const value = this.replaceExpressions(template, { ...context, row });
        const itemTag = showBullets ? "li" : "div";
        return `<${itemTag} style="margin:0 0 ${itemGap}px;">${this.escapeHtml(value)}</${itemTag}>`;
      })
      .join("");

    return `<div class="report-component" style="${this.componentStyle(component)}"><${tag} class="report-list">${items}</${tag}></div>`;
  }

  private renderBarcodePlaceholder(component: ReportComponentDefinition, context: RenderContext): string {
    // Limitação intencional da POC: mantém somente a representação visual do barcode.
    const value = this.replaceExpressions(this.stringProp(component.props, "value") || "BARCODE", context);
    const bars = "repeating-linear-gradient(90deg,#172033 0,#172033 2px,transparent 2px,transparent 5px)";
    return `<div class="report-component" style="${this.componentStyle(component)}">
      <div class="report-placeholder" aria-label="Barcode Placeholder">
        <div style="width:88%;">
          <div style="height:24px;background:${bars};"></div>
          <div style="margin-top:4px;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${this.escapeHtml(value)}</div>
        </div>
      </div>
    </div>`;
  }

  private renderPlaceholder(component: ReportComponentDefinition, title: string, kind: string): string {
    // Limitação intencional da POC: subreports e gráficos são representações visuais.
    return `<div class="report-component" style="${this.componentStyle(component)}">
      <div class="report-placeholder"><div><strong>${this.escapeHtml(kind)}</strong><br><span>${this.escapeHtml(title)}</span></div></div>
    </div>`;
  }

  private renderLine(component: ReportComponentDefinition): string {
    const orientation = this.stringProp(component.props, "orientation") === "vertical" ? "vertical" : "horizontal";
    const color = this.safeCssValue(
      this.stringProp(component.style, "borderColor") || this.stringProp(component.style, "color") || "#172033",
      "#172033"
    );
    const weight = Math.max(1, this.numberProp(component.style, "borderWidth", 1));
    const lineStyle = this.allowedValue(this.stringProp(component.style, "borderStyle"), ["solid", "dashed", "dotted"], "solid");
    const innerStyle =
      orientation === "vertical"
        ? `width:0;height:100%;margin:0 auto;border-left:${weight}px ${lineStyle} ${color};`
        : `width:100%;height:0;margin:${Math.max(0, (component.height - weight) / 2)}px 0 0;border-top:${weight}px ${lineStyle} ${color};`;

    return `<div class="report-component" style="${this.componentStyle(component)}"><div style="${innerStyle}"></div></div>`;
  }

  private renderImage(component: ReportComponentDefinition): string {
    const rawSource = this.stringProp(component.props, "src");
    const src = sanitizeReportImageUrl(rawSource);
    const objectFit = this.allowedValue(this.stringProp(component.props, "objectFit"), ["contain", "cover", "fill", "none"], "contain");
    const horizontalAlign = this.allowedValue(this.stringProp(component.props, "horizontalAlign"), ["left", "center", "right"], "center");
    const verticalAlign = this.allowedValue(this.stringProp(component.props, "verticalAlign"), ["top", "middle", "bottom"], "middle");
    const justifyContent = horizontalAlign === "left" ? "flex-start" : horizontalAlign === "right" ? "flex-end" : "center";
    const alignItems = verticalAlign === "top" ? "flex-start" : verticalAlign === "bottom" ? "flex-end" : "center";
    const objectPosition = `${horizontalAlign} ${verticalAlign === "middle" ? "center" : verticalAlign}`;
    const sizeStyle = objectFit === "none" ? "max-width:100%;max-height:100%;width:auto;height:auto;" : "width:100%;height:100%;";
    const placeholder = rawSource.trim() ? "Imagem inválida" : "Nenhuma imagem selecionada";

    return `<div class="report-component" style="${this.componentStyle(component)}">
      <div class="report-image-frame" style="justify-content:${justifyContent};align-items:${alignItems};">
        ${src
          ? `<img src="${this.escapeAttribute(src)}" alt="Imagem indisponível" style="${sizeStyle}object-fit:${objectFit};object-position:${objectPosition};display:block;" />`
          : `<div class="report-image-placeholder">${placeholder}</div>`}
      </div>
    </div>`;
  }

  private renderTable(component: ReportComponentDefinition, context: RenderContext): string {
    const columns = this.tableColumns(component, context);
    const rows = context.bandType === "detail" && context.row ? [context.row] : context.rows;
    const showHeader = this.booleanProp(component.props, "showHeader", true);
    const showBorders = this.booleanProp(component.props, "showBorders", true);
    const rowHeight = Math.max(12, this.numberProp(component.props, "rowHeight", 24));
    const headerHeight = Math.max(12, this.numberProp(component.props, "headerHeight", 28));
    const allowOverflow = this.booleanProp(component.props, "allowOverflow", false);
    const borderWidth = Math.max(0, this.numberProp(component.style, "borderWidth", 1));
    const borderStyle = this.allowedValue(this.stringProp(component.style, "borderStyle"), ["solid", "dashed", "dotted", "none"], "solid");
    const borderColor = this.safeCssValue(this.stringProp(component.style, "borderColor"), "#d7dee8");
    const cellBorder = showBorders && borderWidth > 0 && borderStyle !== "none"
      ? `border:${borderWidth}px ${borderStyle} ${borderColor};`
      : "border:0;";
    const overflow = allowOverflow ? "visible" : "hidden";
    const tableWidth = allowOverflow ? "width:max-content;min-width:100%;" : "width:100%;";
    const style = `${this.componentStyle(component)};overflow:${overflow}`;

    return `<div class="report-component" style="${style}">
      <table class="report-table" style="${tableWidth}">
        ${showHeader ? `<thead><tr>${columns.map((column) => `<th style="${cellBorder}width:${column.width}px;height:${headerHeight}px;"><div class="report-table-cell" style="height:${headerHeight}px;overflow:${overflow};">${this.escapeHtml(column.label)}</div></th>`).join("")}</tr></thead>` : ""}
        <tbody>
          ${rows
            .map(
              (row) =>
                `<tr>${columns
                  .map((column) => {
                    const field = context.fieldsByName.get(column.fieldName);
                    return `<td style="${cellBorder}width:${column.width}px;height:${rowHeight}px;"><div class="report-table-cell" style="height:${rowHeight}px;overflow:${overflow};">${this.escapeHtml(this.formatValue(row[column.fieldName], field))}</div></td>`;
                  })
                  .join("")}</tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
  }

  private resolveComponentText(component: ReportComponentDefinition, context: RenderContext): string {
    const evaluationTime = this.allowedValue(
      this.stringProp(component.props, "evaluationTime"),
      ["Now", "Report"],
      "Now"
    );

    if (component.type === "staticText") {
      return this.replaceExpressions(this.stringProp(component.props, "text") || this.stringProp(component.props, "content"), context);
    }

    if (component.type === "fieldText") {
      return this.replaceExpressions(
        this.stringProp(component.props, "expression") || `$F{${this.stringProp(component.props, "fieldName")}}`,
        context,
        this.stringProp(component.props, "format"),
        evaluationTime
      );
    }

    if (component.type === "parameterText") {
      return this.replaceExpressions(
        this.stringProp(component.props, "expression") || `$P{${this.stringProp(component.props, "parameterName")}}`,
        context,
        this.stringProp(component.props, "format"),
        evaluationTime
      );
    }

    if (component.type === "variableText") {
      const expression =
        this.stringProp(component.props, "expression") || `$V{${this.stringProp(component.props, "variableName")}}`;
      const format = this.stringProp(component.props, "format");
      return this.replaceExpressions(expression, context, format, evaluationTime);
    }

    if (component.type === "pageNumber") {
      const expression = this.stringProp(component.props, "expression") || "$PAGE_NUMBER";
      return this.replacePageExpressions(expression, context);
    }

    if (component.type === "dateTime") {
      return this.formatDateTime(context.generatedAt, this.stringProp(component.props, "format") || "dd/MM/yyyy HH:mm");
    }

    return "";
  }

  private replaceExpressions(
    value: string,
    context: RenderContext,
    explicitFormat?: string,
    evaluationTime: "Now" | "Report" = "Now"
  ): string {
    const resolved = value.replace(/\$([FPV])\{([^}]+)\}/g, (_match, scope: string, name: string) => {
      if (scope === "F") {
        const field = context.fieldsByName.get(name);
        return context.row ? this.formatValue(context.row[name], field, explicitFormat) : "";
      }

      if (scope === "P") {
        return this.formatValue(context.parameters[name], undefined, explicitFormat);
      }

      const variables = evaluationTime === "Report" ? context.reportVariables : context.variables;
      return this.formatValue(variables[name], undefined, explicitFormat);
    });
    return this.replacePageExpressions(resolved, context);
  }

  private replacePageExpressions(value: string, context: RenderContext): string {
    return value
      .replace(/\$TOTAL_PAGES\b/g, String(context.totalPages))
      .replace(/\$PAGE_NUMBER\b/g, String(context.pageNumber));
  }

  private replaceExpressionsForHtml(value: string, context: RenderContext): string {
    const resolved = value.replace(/\$([FPV])\{([^}]+)\}/g, (_match, scope: string, name: string) => {
      if (scope === "F") {
        const field = context.fieldsByName.get(name);
        return this.escapeHtml(context.row ? this.formatValue(context.row[name], field) : "");
      }
      if (scope === "P") {
        return this.escapeHtml(this.formatValue(context.parameters[name]));
      }
      return this.escapeHtml(this.formatValue(context.variables[name]));
    });
    return this.replacePageExpressions(resolved, context);
  }

  private buildBlocks(rows: ReportRow[], groups: ReportGroup[], variables: ReportVariable[]): RenderBlock[] {
    if (groups.length === 0) {
      return rows.map((row) => ({
        bandId: "detail",
        bandType: "detail",
        row,
        rows: [row],
        variables: {}
      }));
    }

    return this.buildGroupBlocks(this.sortRowsByGroups(rows, groups), groups, variables, 0, {});
  }

  private sortRowsByGroups(rows: ReportRow[], groups: ReportGroup[]): ReportRow[] {
    return rows
      .map((row, index) => ({ row, index }))
      .sort((left, right) => {
        for (const group of groups) {
          const comparison = this.compareValues(left.row[group.fieldName], right.row[group.fieldName]);
          if (comparison !== 0) {
            return group.sortDirection === "desc" ? -comparison : comparison;
          }
        }
        return left.index - right.index;
      })
      .map(({ row }) => row);
  }

  private buildGroupBlocks(
    rows: ReportRow[],
    groups: ReportGroup[],
    variables: ReportVariable[],
    level: number,
    inheritedVariables: Record<string, PrimitiveValue>
  ): RenderBlock[] {
    const group = groups[level];
    if (!group) {
      return rows.map((row) => ({
        bandId: "detail",
        bandType: "detail",
        row,
        rows: [row],
        variables: inheritedVariables
      }));
    }

    return this.groupRows(rows, group).flatMap((rowGroup) => {
      const groupVariables = this.calculateVariables(
        variables.filter(
          (variable) =>
            variable.resetType === "group" &&
            (variable.resetGroupName ? variable.resetGroupName === group.name : level === 0)
        ),
        rowGroup.rows
      );
      const blockVariables = { ...inheritedVariables, ...groupVariables };
      const headerBandId = this.groupHeaderBandId(group.name);
      const footerBandId = this.groupFooterBandId(group.name);
      const nestedBlocks =
        level + 1 < groups.length
          ? this.buildGroupBlocks(rowGroup.rows, groups, variables, level + 1, blockVariables)
          : rowGroup.rows.map((row) => ({
              bandId: "detail",
              bandType: "detail" as ReportBandType,
              row,
              rows: rowGroup.rows,
              variables: blockVariables
            }));

      return [
        {
          bandId: headerBandId,
          bandType: headerBandId as ReportBandType,
          row: rowGroup.rows[0],
          rows: rowGroup.rows,
          variables: blockVariables
        },
        ...nestedBlocks,
        {
          bandId: footerBandId,
          bandType: footerBandId as ReportBandType,
          row: rowGroup.rows[rowGroup.rows.length - 1],
          rows: rowGroup.rows,
          variables: blockVariables
        }
      ];
    });
  }

  private paginateBlocks(
    blocks: RenderBlock[],
    pageConfig: ReportPageConfig,
    bands: Map<string, ReportBandDefinition>,
    baseContext: RenderContext
  ): RenderPage[] {
    const pages: RenderPage[] = [];

    if (blocks.length === 0) {
      return [{ includeTitle: true, includeSummary: true, blocks: [] }];
    }

    let cursor = 0;
    let includeTitle = true;
    while (cursor < blocks.length) {
      const availableHeight = this.availableBlockHeight(pageConfig, bands, includeTitle, false, true, baseContext);
      const pageBlocks: RenderBlock[] = [];
      let usedHeight = 0;

      while (cursor < blocks.length) {
        const block = blocks[cursor];
        const blockHeight = this.blockHeight(block, bands, baseContext);
        if (pageBlocks.length > 0 && usedHeight + blockHeight > availableHeight) {
          break;
        }

        pageBlocks.push(block);
        usedHeight += blockHeight;
        cursor += 1;
      }

      pages.push({ includeTitle, includeSummary: false, blocks: pageBlocks });
      includeTitle = false;
    }

    const lastPage = pages[pages.length - 1];
    const lastAvailableHeight = this.availableBlockHeight(pageConfig, bands, lastPage.includeTitle, true, lastPage.blocks.length > 0, baseContext);
    const lastUsedHeight = lastPage.blocks.reduce((sum, block) => sum + this.blockHeight(block, bands, baseContext), 0);

    if (lastUsedHeight <= lastAvailableHeight) {
      lastPage.includeSummary = true;
    } else {
      pages.push({ includeTitle: false, includeSummary: true, blocks: [] });
    }

    return pages;
  }

  private availableBlockHeight(
    pageConfig: ReportPageConfig,
    bands: Map<string, ReportBandDefinition>,
    includeTitle: boolean,
    includeSummary: boolean,
    includeColumnBands: boolean,
    context: RenderContext
  ): number {
    const reservedHeight =
      (includeTitle ? this.bandHeight(bands, "title", { ...context, bandType: "title" }) : 0) +
      this.bandHeight(bands, "pageHeader", { ...context, bandType: "pageHeader" }) +
      (includeColumnBands ? this.bandHeight(bands, "columnHeader", { ...context, bandType: "columnHeader" }) : 0) +
      (includeColumnBands ? this.bandHeight(bands, "columnFooter", { ...context, bandType: "columnFooter" }) : 0) +
      this.bandHeight(bands, "pageFooter", { ...context, bandType: "pageFooter" }) +
      (includeSummary ? this.bandHeight(bands, "summary", { ...context, bandType: "summary" }) : 0);

    return Math.max(1, this.contentHeight(pageConfig) - reservedHeight);
  }

  private blockHeight(block: RenderBlock, bands: Map<string, ReportBandDefinition>, baseContext: RenderContext): number {
    return this.bandHeight(bands, block.bandId, {
      ...baseContext,
      row: block.row,
      rows: block.rows,
      variables: { ...baseContext.variables, ...block.variables },
      bandType: block.bandType
    });
  }

  private componentStyle(component: ReportComponentDefinition): string {
    const style = component.style;
    const props = component.props;
    const borderWidth = component.type === "line" ? 0 : this.numberProp(style, "borderWidth", component.type === "rectangle" ? 1 : 0);
    const basePadding = component.type === "line" ? 0 : this.numberProp(style, "padding", 4);
    const borderStyle = this.allowedValue(this.stringProp(style, "borderStyle"), ["solid", "dashed", "dotted", "none"], "solid");
    const configuredBackground = this.stringProp(style, "backgroundColor");
    const legacyMode =
      component.type === "rectangle" || (configuredBackground && configuredBackground !== "transparent")
        ? "Opaque"
        : "Transparent";
    const mode = this.allowedValue(this.stringProp(style, "mode"), ["Transparent", "Opaque"], legacyMode);
    const backgroundColor =
      mode === "Transparent"
        ? "transparent"
        : component.type === "rectangle"
          ? this.rectangleBackgroundColor(style, props)
          : configuredBackground || "transparent";
    const borderColor =
      component.type === "rectangle"
        ? this.rectangleBorderColor(style, props)
        : this.stringProp(style, "borderColor") || "#d7dee8";
    const textDecoration = [
      this.booleanProp(style, "underline", false) ? "underline" : "",
      this.booleanProp(style, "strikeThrough", false) ? "line-through" : ""
    ].filter(Boolean).join(" ") || "none";
    const textOverflow = this.allowedValue(this.stringProp(style, "textOverflow"), ["clip", "ellipsis"], "clip");

    return [
      this.positionStyle(component),
      "display:flex",
      `align-items:${this.verticalAlign(this.stringProp(style, "verticalAlign"))}`,
      `justify-content:${this.textAlignToJustify(this.stringProp(style, "textAlign"))}`,
      `padding:${this.numberProp(style, "paddingTop", basePadding)}px ${this.numberProp(style, "paddingRight", basePadding)}px ${this.numberProp(style, "paddingBottom", basePadding)}px ${this.numberProp(style, "paddingLeft", basePadding)}px`,
      `font-family:${this.safeCssValue(this.stringProp(style, "fontFamily"), "Inter, Arial, sans-serif")}`,
      `font-size:${this.numberProp(style, "fontSize", 13)}px`,
      `font-weight:${this.safeCssValue(this.stringProp(style, "fontWeight"), "normal")}`,
      `font-style:${this.allowedValue(this.stringProp(style, "fontStyle"), ["normal", "italic"], "normal")}`,
      `line-height:${this.numberProp(style, "lineHeight", 1.2)}`,
      `letter-spacing:${this.numberProp(style, "letterSpacing", 0)}px`,
      `text-decoration:${textDecoration}`,
      `color:${this.safeCssValue(this.stringProp(style, "color"), "#172033")}`,
      `background:${this.safeCssValue(backgroundColor, "transparent")}`,
      `border-style:${borderStyle}`,
      `border-color:${this.safeCssValue(borderColor, "#d7dee8")}`,
      `border-top-width:${component.type === "line" ? 0 : Math.max(0, this.numberProp(style, "borderTopWidth", borderWidth))}px`,
      `border-right-width:${component.type === "line" ? 0 : Math.max(0, this.numberProp(style, "borderRightWidth", borderWidth))}px`,
      `border-bottom-width:${component.type === "line" ? 0 : Math.max(0, this.numberProp(style, "borderBottomWidth", borderWidth))}px`,
      `border-left-width:${component.type === "line" ? 0 : Math.max(0, this.numberProp(style, "borderLeftWidth", borderWidth))}px`,
      `border-radius:${Math.max(0, this.numberProp(style, "borderRadius", 0))}px`,
      `text-align:${this.allowedValue(this.stringProp(style, "textAlign"), ["left", "center", "right", "justify"], "left")}`,
      textOverflow === "ellipsis" ? "white-space:nowrap;text-overflow:ellipsis" : "white-space:normal;text-overflow:clip"
    ].join(";");
  }

  private positionStyle(component: ReportComponentDefinition): string {
    return [
      `left:${this.safeNumber(component.x, 0)}px`,
      `top:${this.safeNumber(component.y, 0)}px`,
      `width:${Math.max(1, this.safeNumber(component.width, 1))}px`,
      `height:${Math.max(1, this.safeNumber(component.height, 1))}px`,
      `z-index:${Math.max(0, this.safeNumber(component.zIndex, 1))}`
    ].join(";");
  }

  private rectangleBackgroundColor(style: JsonObject, props: JsonObject): string {
    const configured = this.stringProp(style, "backgroundColor");
    const legacy = this.stringProp(props, "fill");
    if (legacy && (!configured || configured === "transparent")) return legacy;
    return configured || legacy || "transparent";
  }

  private rectangleBorderColor(style: JsonObject, props: JsonObject): string {
    const configured = this.stringProp(style, "borderColor");
    const legacy = this.stringProp(props, "border");
    if (legacy && (!configured || configured === "#d7dee8")) return legacy;
    return configured || legacy || "#172033";
  }

  private tableColumns(component: ReportComponentDefinition, context: RenderContext) {
    const columns = Array.isArray(component.props.columns) ? component.props.columns : [];
    const normalized = columns
      .map((column) => (column && typeof column === "object" ? (column as JsonObject) : null))
      .filter((column): column is JsonObject => Boolean(column))
      .map((column) => ({
        fieldName: this.stringProp(column, "fieldName"),
        label: this.stringProp(column, "label") || this.stringProp(column, "fieldName"),
        width: Math.max(24, this.numberProp(column, "width", 120))
      }))
      .filter((column) => column.fieldName.length > 0);

    if (normalized.length > 0) {
      return normalized;
    }

    return Array.from(context.fieldsByName.values()).map((field) => ({
      fieldName: field.name,
      label: field.label ?? field.name,
      width: 120
    }));
  }

  private normalizeBands(bands: ReportBandDefinition[], groups: ReportGroup[]): Map<string, ReportBandDefinition> {
    const byId = new Map<string, ReportBandDefinition>();
    for (const band of bands) {
      byId.set(band.id || band.type, band);
    }

    const standardBands: ReportBandType[] = [
      "title",
      "pageHeader",
      "columnHeader",
      "detail",
      "columnFooter",
      "pageFooter",
      "summary"
    ];
    for (const bandType of standardBands) {
      if (!byId.has(bandType)) {
        byId.set(bandType, { id: bandType, type: bandType, height: 0, enabled: false, components: [] });
      }
    }

    for (const group of groups) {
      const headerId = this.groupHeaderBandId(group.name);
      const footerId = this.groupFooterBandId(group.name);
      if (!byId.has(headerId)) {
        byId.set(headerId, this.normalizeGroupBand(group.headerBand, headerId, 40));
      }
      if (!byId.has(footerId)) {
        byId.set(footerId, this.normalizeGroupBand(group.footerBand, footerId, 40));
      }
    }

    return byId;
  }

  private groupRows(rows: ReportRow[], group: ReportGroup): Array<{ key: string; rows: ReportRow[] }> {
    const groups: Array<{ key: string; rows: ReportRow[] }> = [];

    for (const row of rows) {
      const key = this.groupKey(row[group.fieldName]);
      const current = groups[groups.length - 1];
      if (current && current.key === key) {
        current.rows.push(row);
      } else {
        groups.push({ key, rows: [row] });
      }
    }

    return groups;
  }

  private calculateVariables(variables: ReportVariable[], rows: ReportRow[]): Record<string, PrimitiveValue> {
    return Object.fromEntries(variables.map((variable) => [variable.name, this.calculateVariable(variable, rows)]));
  }

  private calculateVariable(variable: ReportVariable, rows: ReportRow[]): PrimitiveValue {
    const values = variable.fieldName
      ? rows.map((row) => row[variable.fieldName as string]).filter((value) => value !== null && value !== undefined)
      : [];

    if (variable.calculation === "count") {
      return variable.fieldName ? values.length : rows.length;
    }

    if (variable.calculation === "sum" || variable.calculation === "avg") {
      const numericValues = values.map((value) => Number(value)).filter((value) => Number.isFinite(value));
      const sum = numericValues.reduce((total, value) => total + value, 0);
      return variable.calculation === "avg" ? (numericValues.length > 0 ? sum / numericValues.length : 0) : sum;
    }

    if (variable.calculation === "min" || variable.calculation === "max") {
      if (values.length === 0) {
        return null;
      }

      return values.reduce((selected, value) => {
        const comparison = this.compareValues(value, selected);
        return variable.calculation === "min"
          ? comparison < 0
            ? value
            : selected
          : comparison > 0
            ? value
            : selected;
      }, values[0]) as PrimitiveValue;
    }

    return null;
  }

  private normalizeGroupBand(band: ReportBandDefinition | undefined, id: string, height: number): ReportBandDefinition {
    return {
      id,
      type: id as ReportBandType,
      height: band?.height ?? height,
      enabled: band?.enabled === undefined ? true : band.enabled,
      backgroundColor: band?.backgroundColor,
      splitType: band?.splitType,
      printWhenExpression: band?.printWhenExpression,
      components: band?.components ?? []
    };
  }

  private groupHeaderBandId(groupName: string): string {
    return `groupHeader:${groupName}`;
  }

  private groupFooterBandId(groupName: string): string {
    return `groupFooter:${groupName}`;
  }

  private bandHeight(bands: Map<string, ReportBandDefinition>, bandId: string, context?: RenderContext): number {
    const band = bands.get(bandId);
    if (!band || band.enabled === false) {
      return 0;
    }
    if (context && !this.shouldRenderBand(band, context)) {
      return 0;
    }
    return Math.max(0, band.height ?? 0);
  }

  private shouldRenderBand(band: ReportBandDefinition, context: RenderContext): boolean {
    return this.evaluatePrintWhen(
      band.printWhenExpression,
      context,
      `Expressão inválida em Print When Expression da Band ${band.id || band.type}.`
    );
  }

  private shouldRenderComponent(component: ReportComponentDefinition, context: RenderContext): boolean {
    return this.evaluatePrintWhen(
      this.componentPrintWhenExpression(component),
      context,
      `Expressão inválida em Print When Expression do componente ${this.componentIdentifier(component)}.`
    );
  }

  private evaluatePrintWhen(expression: string | null | undefined, context: RenderContext, message: string): boolean {
    try {
      return evaluatePrintWhenExpression(expression, {
        fields: context.row ?? {},
        parameters: context.parameters,
        variables: context.variables
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Expressão inválida.";
      throw new PrintWhenExpressionError(`${message} ${detail}`);
    }
  }

  private componentPrintWhenExpression(component: ReportComponentDefinition): string | null | undefined {
    if (typeof component.printWhenExpression === "string" || component.printWhenExpression === null) {
      return component.printWhenExpression;
    }
    return this.stringProp(component.props, "printWhenExpression");
  }

  private componentIdentifier(component: ReportComponentDefinition): string {
    return (
      this.stringProp(component.props, "text") ||
      this.stringProp(component.props, "expression") ||
      this.stringProp(component.props, "label") ||
      this.stringProp(component.props, "title") ||
      component.id
    );
  }

  private groupKey(value: unknown): string {
    if (value === null || value === undefined) {
      return "";
    }

    if (value instanceof Date) {
      return value.toISOString();
    }

    if (typeof value === "object") {
      return JSON.stringify(value);
    }

    return String(value);
  }

  private compareValues(left: unknown, right: unknown): number {
    const leftNumber = Number(left);
    const rightNumber = Number(right);
    if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
      return leftNumber - rightNumber;
    }

    const leftDate = left instanceof Date ? left.getTime() : Date.parse(String(left));
    const rightDate = right instanceof Date ? right.getTime() : Date.parse(String(right));
    if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) {
      return leftDate - rightDate;
    }

    return String(left ?? "").localeCompare(String(right ?? ""));
  }

  private formatValue(value: unknown, field?: ReportField, explicitFormat?: string): string {
    if (value === null || value === undefined) {
      return "";
    }

    const format = explicitFormat || field?.format;
    if (format === "number" || format === "decimal" || format === "money" || format === "currency" || format === "percent") {
      const numberValue = Number(value);
      if (!Number.isFinite(numberValue)) {
        return String(value);
      }

      if (format === "money" || format === "currency") {
        return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(numberValue);
      }

      if (format === "percent") {
        return new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 }).format(numberValue);
      }

      return new Intl.NumberFormat("pt-BR", {
        minimumFractionDigits: format === "decimal" ? 2 : 0,
        maximumFractionDigits: format === "decimal" ? 2 : 2
      }).format(numberValue);
    }

    if (format === "date" || format === "datetime" || format === "time") {
      if (format === "time" && typeof value === "string") {
        const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(value);
        if (time) {
          const hours = Number(time[1]);
          const minutes = Number(time[2]);
          const seconds = Number(time[3] ?? 0);
          if (hours <= 23 && minutes <= 59 && seconds <= 59) {
            return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}${time[3] ? `:${String(seconds).padStart(2, "0")}` : ""}`;
          }
        }
      }

      const date = value instanceof Date ? value : new Date(String(value));
      if (Number.isNaN(date.getTime())) {
        return String(value);
      }

      return new Intl.DateTimeFormat("pt-BR", {
        ...(format !== "time" ? { dateStyle: "short" as const } : {}),
        ...(format === "datetime" || format === "time" ? { timeStyle: "short" as const } : {})
      }).format(date);
    }

    if (value instanceof Date) {
      return value.toISOString();
    }

    if (typeof value === "object") {
      return JSON.stringify(value);
    }

    return String(value);
  }

  private formatDateTime(value: Date, format: string): string {
    const parts: Record<string, string> = {
      yyyy: String(value.getFullYear()),
      MM: String(value.getMonth() + 1).padStart(2, "0"),
      dd: String(value.getDate()).padStart(2, "0"),
      HH: String(value.getHours()).padStart(2, "0"),
      mm: String(value.getMinutes()).padStart(2, "0"),
      ss: String(value.getSeconds()).padStart(2, "0")
    };
    const safeFormat = format && format.length <= 80 ? format : "dd/MM/yyyy HH:mm";
    return safeFormat.replace(/yyyy|MM|dd|HH|mm|ss/g, (token) => parts[token]);
  }

  private sanitizeRichText(value: string): string {
    const normalized = value.replace(
      /<\s*(\/?)\s*(b|strong|i|em|u|span|br)\b[^>]*>/gi,
      (_match, closing: string, tag: string) => (tag.toLowerCase() === "br" ? "<br>" : `<${closing ? "/" : ""}${tag.toLowerCase()}>`)
    );
    const escaped = this.escapeHtml(normalized);
    return escaped
      .replace(/&lt;(\/?)(b|strong|i|em|u|span)&gt;/gi, "<$1$2>")
      .replace(/&lt;br\s*\/?&gt;/gi, "<br>");
  }

  private isRenderedContentBlank(value: string): boolean {
    return value
      .replace(/<br\s*\/?\s*>/gi, "")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .trim().length === 0;
  }

  private contentWidth(pageConfig: ReportPageConfig): number {
    return Math.max(1, pageConfig.widthPx - pageConfig.marginLeft - pageConfig.marginRight);
  }

  private contentHeight(pageConfig: ReportPageConfig): number {
    return Math.max(1, pageConfig.heightPx - pageConfig.marginTop - pageConfig.marginBottom);
  }

  private stringProp(value: JsonObject, key: string): string {
    const candidate = value[key];
    return typeof candidate === "string" ? candidate : "";
  }

  private numberProp(value: JsonObject, key: string, fallback: number): number {
    const candidate = value[key];
    return typeof candidate === "number" && Number.isFinite(candidate) ? candidate : fallback;
  }

  private booleanProp(value: JsonObject, key: string, fallback: boolean): boolean {
    const candidate = value[key];
    return typeof candidate === "boolean" ? candidate : fallback;
  }

  private safeNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
  }

  private safeCssValue(value: string, fallback: string): string {
    if (!value) {
      return fallback;
    }

    return /[;{}<>]/.test(value) ? fallback : value;
  }

  private safeClassName(value: string): string {
    return value.replace(/[^a-zA-Z0-9_-]/g, "-");
  }

  private allowedValue<T extends string>(value: string, allowed: T[], fallback: T): T {
    return allowed.includes(value as T) ? (value as T) : fallback;
  }

  private verticalAlign(value: string): string {
    if (value === "top") return "flex-start";
    if (value === "bottom") return "flex-end";
    return "center";
  }

  private textAlignToJustify(value: string): string {
    if (value === "center") return "center";
    if (value === "right") return "flex-end";
    return "flex-start";
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  private escapeAttribute(value: string): string {
    return this.escapeHtml(value).replace(/`/g, "&#096;");
  }
}
