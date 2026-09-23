import type {
  JsonObject,
  PrimitiveValue,
  ReportBandDefinition,
  ReportComponentDefinition,
  ReportComponentType,
  ReportGroup,
  ReportLayout,
  ReportVariable
} from "@poc-report-builder/shared";
import { describe, expect, it } from "vitest";
import { ReportRendererService } from "./report-renderer.service";

const component = (
  id: string,
  type: ReportComponentType,
  props: JsonObject,
  y = 0
): ReportComponentDefinition => ({
  id,
  type,
  x: 0,
  y,
  width: 320,
  height: 40,
  locked: false,
  visible: true,
  style: {},
  props
});

const band = (
  type: ReportBandDefinition["type"],
  height: number,
  components: ReportComponentDefinition[] = []
): ReportBandDefinition => ({
  id: type,
  type,
  height,
  components
});

const render = (layout: ReportLayout, rows: Array<Record<string, unknown>>, groups: ReportGroup[] = []) =>
  new ReportRendererService().render({
    reportName: "Renderer test",
    layout,
    fields: [
      { name: "name", label: "Name", type: "text" },
      { name: "country", label: "Country", type: "text" },
      { name: "category", label: "Category", type: "text" },
      { name: "valor", label: "Valor", type: "decimal" },
      { name: "status", label: "Status", type: "text" }
    ],
    parameters: {},
    variables: {},
    variableDefinitions: [],
    groups,
    rows
  });

const renderWithContext = (
  layout: ReportLayout,
  rows: Array<Record<string, unknown>>,
  options: {
    parameters?: Record<string, unknown>;
    variables?: Record<string, PrimitiveValue>;
    variableDefinitions?: ReportVariable[];
    groups?: ReportGroup[];
  } = {}
) =>
  new ReportRendererService().render({
    reportName: "Renderer test",
    layout,
    fields: [
      { name: "name", label: "Name", type: "text" },
      { name: "country", label: "Country", type: "text" },
      { name: "category", label: "Category", type: "text" },
      { name: "valor", label: "Valor", type: "decimal" },
      { name: "status", label: "Status", type: "text" }
    ],
    parameters: options.parameters ?? {},
    variables: options.variables ?? {},
    variableDefinitions: options.variableDefinitions ?? [],
    groups: options.groups ?? [],
    rows
  });

const textLayout = (components: ReportComponentDefinition[]): ReportLayout => ({
  pageConfig: {
    size: "A4",
    orientation: "portrait",
    unit: "px",
    widthPx: 794,
    heightPx: 1123,
    marginTop: 20,
    marginRight: 20,
    marginBottom: 20,
    marginLeft: 20,
    gridSize: 8
  },
  bands: [
    band("title", 0),
    band("pageHeader", 0),
    band("columnHeader", 0),
    band("detail", 80, components),
    band("columnFooter", 0),
    band("pageFooter", 0),
    band("summary", 0)
  ],
  page: { width: 794, height: 1123, margin: 20 },
  elements: []
});

describe("ReportRendererService", () => {
  it("sanitizes rich text tags and escapes values returned by the database", () => {
    const richText = component("rich", "richText", {
      html: "<strong>Allowed</strong><script>alert(1)</script>$F{name}<span onclick=\"bad()\">blocked</span>"
    });
    const layout: ReportLayout = {
      pageConfig: {
        size: "A4",
        orientation: "portrait",
        unit: "px",
        widthPx: 794,
        heightPx: 1123,
        marginTop: 20,
        marginRight: 20,
        marginBottom: 20,
        marginLeft: 20,
        gridSize: 8
      },
      bands: [
        band("title", 0),
        band("pageHeader", 0),
        band("columnHeader", 0),
        band("detail", 80, [richText]),
        band("columnFooter", 0),
        band("pageFooter", 0),
        band("summary", 0)
      ],
      page: { width: 794, height: 1123, margin: 20 },
      elements: []
    };

    const html = render(layout, [{ name: "<b>Database value</b>" }]);

    expect(html).toContain("<strong>Allowed</strong>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;b&gt;Database value&lt;/b&gt;");
    expect(html).not.toContain("onclick=");
  });

  it("formats money values using the pt-BR locale", () => {
    const money = component("money", "fieldText", { expression: "$F{valor}", format: "money" });

    const html = render(textLayout([money]), [{ valor: 1234.5 }]);

    expect(html).toContain("R$");
    expect(html).toContain("1.234,50");
  });

  it("renders an empty value when blankWhenNull is enabled", () => {
    const blank = component("blank", "fieldText", { expression: "$F{name}", blankWhenNull: true });

    const html = render(textLayout([blank]), [{ name: null }]);

    expect(html).toContain('<div class="report-component"');
    expect(html).not.toContain(">null<");
  });

  it("omits a blank component when removeLineWhenBlank is enabled", () => {
    const blank = component("blank", "fieldText", { expression: "$F{name}", removeLineWhenBlank: true });

    const html = render(textLayout([blank]), [{ name: null }]);

    expect(html.match(/<span class="report-text">/g)).toBeNull();
  });

  it("applies ellipsis overflow and the configured text style", () => {
    const styled = {
      ...component("styled", "staticText", { text: "Long text" }),
      style: {
        fontFamily: "Georgia",
        fontSize: 18,
        fontWeight: "bold",
        fontStyle: "italic",
        underline: true,
        strikeThrough: true,
        color: "#123456",
        textAlign: "center",
        verticalAlign: "bottom",
        lineHeight: 1.5,
        letterSpacing: 1.25,
        paddingTop: 1,
        paddingRight: 2,
        paddingBottom: 3,
        paddingLeft: 4,
        textOverflow: "ellipsis"
      }
    } satisfies ReportComponentDefinition;

    const html = render(textLayout([styled]), [{}]);

    expect(html).toContain("font-family:Georgia");
    expect(html).toContain("font-size:18px");
    expect(html).toContain("font-weight:bold");
    expect(html).toContain("font-style:italic");
    expect(html).toContain("text-decoration:underline line-through");
    expect(html).toContain("color:#123456");
    expect(html).toContain("align-items:flex-end");
    expect(html).toContain("padding:1px 2px 3px 4px");
    expect(html).toContain("line-height:1.5");
    expect(html).toContain("letter-spacing:1.25px");
    expect(html).toContain("white-space:nowrap;text-overflow:ellipsis");
  });

  it("escapes rich text markup when markup is None", () => {
    const plainRichText = {
      ...component("plain-rich", "richText", { html: "<strong>Literal</strong>" }),
      style: { markup: "none" }
    } satisfies ReportComponentDefinition;

    const html = render(textLayout([plainRichText]), [{}]);

    expect(html).toContain("&lt;strong&gt;Literal&lt;/strong&gt;");
    expect(html).not.toContain("<strong>Literal</strong>");
  });

  it("does not render invisible components", () => {
    const hidden = {
      ...component("hidden", "staticText", { text: "HIDDEN COMPONENT" }),
      visible: false
    } satisfies ReportComponentDefinition;

    const html = render(textLayout([hidden]), [{}]);

    expect(html).not.toContain("HIDDEN COMPONENT");
  });

  it("applies geometry, z-index, opaque background and individual borders", () => {
    const rectangle = {
      ...component("rectangle", "rectangle", {}),
      x: 12,
      y: 13,
      width: 140,
      height: 55,
      zIndex: 7,
      style: {
        mode: "Opaque",
        backgroundColor: "#abcdef",
        borderTopWidth: 1,
        borderRightWidth: 2,
        borderBottomWidth: 3,
        borderLeftWidth: 4,
        borderColor: "#123456",
        borderStyle: "dotted",
        borderRadius: 6
      }
    } satisfies ReportComponentDefinition;

    const html = render(textLayout([rectangle]), [{}]);

    expect(html).toContain("left:12px;top:13px;width:140px;height:55px;z-index:7");
    expect(html).toContain("background:#abcdef");
    expect(html).toContain("border-style:dotted");
    expect(html).toContain("border-color:#123456");
    expect(html).toContain("border-top-width:1px");
    expect(html).toContain("border-right-width:2px");
    expect(html).toContain("border-bottom-width:3px");
    expect(html).toContain("border-left-width:4px");
    expect(html).toContain("border-radius:6px");
  });

  it("ignores backgroundColor in Transparent mode", () => {
    const transparent = {
      ...component("transparent", "staticText", { text: "Transparent" }),
      style: { mode: "Transparent", backgroundColor: "#ff0000" }
    } satisfies ReportComponentDefinition;

    const html = render(textLayout([transparent]), [{}]);

    expect(html).toContain("background:transparent");
    expect(html).not.toContain("background:#ff0000");
  });

  it("keeps legacy components with a configured background opaque when mode is absent", () => {
    const legacyHeader = {
      ...component("legacy-header", "staticText", { text: "Legacy header" }),
      style: { color: "#ffffff", backgroundColor: "#12324a" }
    } satisfies ReportComponentDefinition;

    const html = render(textLayout([legacyHeader]), [{}]);

    expect(html).toContain("background:#12324a");
    expect(html).toContain("color:#ffffff");
  });

  it("renders safe images with fit and alignment and rejects unsafe sources", () => {
    const safeImage = component("safe-image", "image", {
      src: "https://example.com/logo.png",
      objectFit: "cover",
      horizontalAlign: "right",
      verticalAlign: "bottom"
    });
    const unsafeImage = {
      ...component("unsafe-image", "image", { src: "javascript:alert(1)" }),
      y: 42
    };

    const html = render(textLayout([safeImage, unsafeImage]), [{}]);

    expect(html).toContain('src="https://example.com/logo.png"');
    expect(html).toContain("object-fit:cover");
    expect(html).toContain("object-position:right bottom");
    expect(html).toContain("justify-content:flex-end;align-items:flex-end");
    expect(html).toContain("Imagem inválida");
    expect(html).not.toContain("javascript:alert(1)");
  });

  it("renders line orientation, width, style and color", () => {
    const line = {
      ...component("line", "line", { orientation: "vertical" }),
      style: { borderWidth: 3, borderStyle: "dashed", borderColor: "#ff0000" }
    } satisfies ReportComponentDefinition;

    const html = render(textLayout([line]), [{}]);

    expect(html).toContain("border-left:3px dashed #ff0000");
    expect(html).toContain("width:0;height:100%");
  });

  it("renders real table fields with configured headers, borders and heights", () => {
    const table = {
      ...component("table", "table", {
        columns: [
          { fieldName: "name", label: "Nome", width: 180 },
          { fieldName: "valor", label: "Valor", width: 100 }
        ],
        showHeader: true,
        showBorders: true,
        rowHeight: 31,
        headerHeight: 29,
        allowOverflow: false
      }),
      style: { borderWidth: 2, borderStyle: "dotted", borderColor: "#123456" }
    } satisfies ReportComponentDefinition;

    const html = render(textLayout([table]), [{ name: "Produto A", valor: 19.9 }]);

    expect(html).toContain("<thead>");
    expect(html).toContain("Nome");
    expect(html).toContain("Produto A");
    expect(html).toContain("19.9");
    expect(html).toContain("border:2px dotted #123456");
    expect(html).toContain("height:29px;overflow:hidden");
    expect(html).toContain("height:31px;overflow:hidden");
  });

  it("hides table headers and borders when disabled", () => {
    const table = component("table", "table", {
      columns: [{ fieldName: "name", label: "Nome", width: 180 }],
      showHeader: false,
      showBorders: false
    });

    const html = render(textLayout([table]), [{ name: "Produto B" }]);

    expect(html).not.toContain("<thead>");
    expect(html).toContain("border:0;");
    expect(html).toContain("Produto B");
  });

  it("renders exact page expressions after pagination", () => {
    const pageNumber = component("page", "pageNumber", {
      expression: "$PAGE_NUMBER / $TOTAL_PAGES"
    });
    const layout: ReportLayout = {
      pageConfig: {
        size: "A4",
        orientation: "portrait",
        unit: "px",
        widthPx: 400,
        heightPx: 400,
        marginTop: 20,
        marginRight: 20,
        marginBottom: 20,
        marginLeft: 20,
        gridSize: 8
      },
      bands: [
        band("title", 0),
        band("pageHeader", 0),
        band("columnHeader", 0),
        band("detail", 300),
        band("columnFooter", 0),
        band("pageFooter", 20, [pageNumber]),
        band("summary", 0)
      ],
      page: { width: 400, height: 400, margin: 20 },
      elements: []
    };

    const html = render(layout, [{ name: "first" }, { name: "second" }]);

    expect(html).toContain(">1 / 2</span>");
    expect(html).toContain(">2 / 2</span>");
  });

  it("renders list and future component placeholders without executable content", () => {
    const layout: ReportLayout = {
      pageConfig: {
        size: "A4",
        orientation: "portrait",
        unit: "px",
        widthPx: 794,
        heightPx: 1123,
        marginTop: 20,
        marginRight: 20,
        marginBottom: 20,
        marginLeft: 20,
        gridSize: 8
      },
      bands: [
        band("title", 0),
        band("pageHeader", 0),
        band("columnHeader", 0),
        band("detail", 160, [
          component("list", "list", { itemTemplate: "$F{name}", showBullets: true }),
          component("barcode", "barcode", { value: "$F{name}" }, 45),
          component("subreport", "subreport", { label: "Items" }, 90),
          component("chart", "chart", { title: "Revenue" }, 120)
        ]),
        band("columnFooter", 0),
        band("pageFooter", 0),
        band("summary", 0)
      ],
      page: { width: 794, height: 1123, margin: 20 },
      elements: []
    };

    const html = render(layout, [{ name: "Safe item" }]);

    expect(html).toContain("<li");
    expect(html).toContain("Safe item");
    expect(html).toContain("Barcode Placeholder");
    expect(html).toContain("Subreport Placeholder");
    expect(html).toContain("Chart Placeholder");
  });

  it("does not render disabled Bands", () => {
    const hiddenTitle = band("title", 40, [component("hidden", "staticText", { text: "HIDDEN TITLE" })]);
    hiddenTitle.enabled = false;
    const layout: ReportLayout = {
      pageConfig: { ...DEFAULT_PAGE_CONFIG },
      bands: [
        hiddenTitle,
        band("pageHeader", 0),
        band("columnHeader", 0),
        band("detail", 40, [component("detail", "fieldText", { expression: "$F{name}" })]),
        band("columnFooter", 0),
        band("pageFooter", 0),
        band("summary", 0)
      ],
      page: { width: 794, height: 1123, margin: 20 },
      elements: []
    };

    const html = render(layout, [{ name: "Visible detail" }]);

    expect(html).not.toContain("HIDDEN TITLE");
    expect(html).toContain("Visible detail");
  });

  it("respects Print When Expression for Bands and components", () => {
    const conditionalDetail = band("detail", 40, [
      component("name", "fieldText", { expression: "$F{name}" }),
      {
        ...component("vip", "staticText", { text: "VIP ONLY" }),
        printWhenExpression: "$F{status} == 'VIP'"
      }
    ]);
    conditionalDetail.printWhenExpression = "$F{valor} > 0";

    const layout: ReportLayout = {
      pageConfig: { ...DEFAULT_PAGE_CONFIG },
      bands: [
        band("title", 0),
        band("pageHeader", 0),
        band("columnHeader", 0),
        conditionalDetail,
        band("columnFooter", 0),
        band("pageFooter", 0),
        band("summary", 0)
      ],
      page: { width: 794, height: 1123, margin: 20 },
      elements: []
    };

    const html = render(layout, [
      { name: "Visible VIP", valor: 10, status: "VIP" },
      { name: "Visible regular", valor: 5, status: "REGULAR" },
      { name: "Hidden row", valor: -1, status: "VIP" }
    ]);

    expect(html).toContain("Visible VIP");
    expect(html).toContain("Visible regular");
    expect(html).not.toContain("Hidden row");
    expect(html.match(/VIP ONLY/g)).toHaveLength(1);
  });

  it("throws a clear error for invalid Print When Expression", () => {
    const invalidComponent = {
      ...component("invalid", "staticText", { text: "Invalid" }),
      printWhenExpression: "$F{valor} >"
    };
    const layout: ReportLayout = {
      pageConfig: { ...DEFAULT_PAGE_CONFIG },
      bands: [
        band("title", 0),
        band("pageHeader", 0),
        band("columnHeader", 0),
        band("detail", 40, [invalidComponent]),
        band("columnFooter", 0),
        band("pageFooter", 0),
        band("summary", 0)
      ],
      page: { width: 794, height: 1123, margin: 20 },
      elements: []
    };

    expect(() => render(layout, [{ valor: 10 }])).toThrow("Expressão inválida em Print When Expression do componente");
  });

  it("renders nested header and footer Bands for multiple groups", () => {
    const countryHeader = band("groupHeader:country_group", 30, [
      component("country-header", "fieldText", { expression: "$F{country}" })
    ]);
    const categoryHeader = band("groupHeader:category_group", 30, [
      component("category-header", "fieldText", { expression: "$F{category}" })
    ]);
    const countryFooter = band("groupFooter:country_group", 20, [
      component("country-footer", "staticText", { text: "COUNTRY FOOTER" })
    ]);
    const categoryFooter = band("groupFooter:category_group", 20, [
      component("category-footer", "staticText", { text: "CATEGORY FOOTER" })
    ]);
    const groups: ReportGroup[] = [
      {
        id: "country",
        name: "country_group",
        fieldName: "country",
        sortDirection: "asc",
        enabled: true,
        headerBand: countryHeader,
        footerBand: countryFooter
      },
      {
        id: "category",
        name: "category_group",
        fieldName: "category",
        sortDirection: "asc",
        enabled: true,
        headerBand: categoryHeader,
        footerBand: categoryFooter
      }
    ];
    const layout: ReportLayout = {
      pageConfig: { ...DEFAULT_PAGE_CONFIG },
      bands: [
        band("detail", 30, [component("detail", "fieldText", { expression: "$F{name}" })]),
        countryHeader,
        categoryHeader,
        categoryFooter,
        countryFooter
      ],
      page: { width: 794, height: 1123, margin: 20 },
      elements: []
    };

    const html = render(
      layout,
      [
        { country: "BR", category: "A", name: "First" },
        { country: "BR", category: "B", name: "Second" },
        { country: "US", category: "A", name: "Third" }
      ],
      groups
    );

    expect(html.match(/COUNTRY FOOTER/g)).toHaveLength(2);
    expect(html.match(/CATEGORY FOOTER/g)).toHaveLength(3);
    expect(html).toContain("First");
    expect(html).toContain("Second");
    expect(html).toContain("Third");
  });

  it("resolves static, field, parameter and variable text consistently", () => {
    const layout = textLayout([
      component("static", "staticText", { text: "Cabeçalho fixo" }),
      { ...component("field", "fieldText", { expression: "$F{valor}", format: "money" }, 10), x: 10 },
      { ...component("parameter", "parameterText", { expression: "$P{periodo}" }, 20), x: 20 },
      { ...component("variable", "variableText", { expression: "$V{total}" }, 30), x: 30 }
    ]);

    const html = renderWithContext(layout, [{ valor: 42.5 }], {
      parameters: { periodo: "Setembro" },
      variables: { total: 99 }
    });

    expect(html).toContain("Cabeçalho fixo");
    expect(html).toContain("R$");
    expect(html).toContain("42,50");
    expect(html).toContain("Setembro");
    expect(html).toContain(">99</span>");
  });

  it("renders missing field, parameter and variable references as blank values", () => {
    const layout = textLayout([
      component("field", "fieldText", { expression: "[$F{missing_field}]" }),
      component("parameter", "parameterText", { expression: "[$P{missing_parameter}]" }, 20),
      component("variable", "variableText", { expression: "[$V{missing_variable}]" }, 40)
    ]);

    const html = renderWithContext(layout, [{}]);

    expect(html.match(/\[\]<\/span>/g)).toHaveLength(3);
    expect(html).not.toContain("undefined");
    expect(html).not.toContain("null");
  });

  it("renders all standard Bands with configured height and background without Designer overflow alerts", () => {
    const markerBand = (type: ReportBandDefinition["type"], marker: string, height: number) => ({
      ...band(type, height, [{ ...component(`${type}-marker`, "staticText", { text: marker }), y: height + 10 }]),
      backgroundColor: "#f0f9ff"
    });
    const layout: ReportLayout = {
      pageConfig: { ...DEFAULT_PAGE_CONFIG },
      bands: [
        markerBand("title", "TITLE_MARKER", 31),
        markerBand("pageHeader", "PAGE_HEADER_MARKER", 32),
        markerBand("columnHeader", "COLUMN_HEADER_MARKER", 33),
        markerBand("detail", "DETAIL_MARKER", 34),
        markerBand("columnFooter", "COLUMN_FOOTER_MARKER", 35),
        markerBand("pageFooter", "PAGE_FOOTER_MARKER", 36),
        markerBand("summary", "SUMMARY_MARKER", 37)
      ],
      page: { width: 794, height: 1123, margin: 20 },
      elements: []
    };

    const html = render(layout, [{}]);

    for (const marker of ["TITLE", "PAGE_HEADER", "COLUMN_HEADER", "DETAIL", "COLUMN_FOOTER", "PAGE_FOOTER", "SUMMARY"]) {
      expect(html).toContain(`${marker}_MARKER`);
    }
    expect(html).toContain("height:31px;background:#f0f9ff");
    expect(html).toContain("height:37px;background:#f0f9ff");
    expect(html).not.toContain("Componentes ultrapassam");
    expect(html).not.toContain("alerta de overflow");
  });

  it("sorts nested groups by their configured directions and calculates group-reset variables", () => {
    const countryHeader = band("groupHeader:country_group", 24, [
      component("country-header", "fieldText", { expression: "COUNTRY:$F{country}" })
    ]);
    const countryFooter = band("groupFooter:country_group", 24, [
      component("country-total", "variableText", { expression: "TOTAL:$V{group_total}" })
    ]);
    const categoryHeader = band("groupHeader:category_group", 24, [
      component("category-header", "fieldText", { expression: "CATEGORY:$F{category}" })
    ]);
    const categoryFooter = band("groupFooter:category_group", 12);
    const groups: ReportGroup[] = [
      {
        id: "country",
        name: "country_group",
        fieldName: "country",
        sortDirection: "desc",
        enabled: true,
        headerBand: countryHeader,
        footerBand: countryFooter
      },
      {
        id: "category",
        name: "category_group",
        fieldName: "category",
        sortDirection: "asc",
        enabled: true,
        headerBand: categoryHeader,
        footerBand: categoryFooter
      }
    ];
    const groupTotal: ReportVariable = {
      id: "group-total",
      name: "group_total",
      label: "Total do grupo",
      type: "decimal",
      calculation: "sum",
      fieldName: "valor",
      resetType: "group",
      resetGroupName: "country_group",
      expression: "sum(valor)"
    };
    const layout: ReportLayout = {
      pageConfig: { ...DEFAULT_PAGE_CONFIG },
      bands: [
        band("detail", 20, [component("detail", "fieldText", { expression: "$F{name}" })]),
        countryHeader,
        categoryHeader,
        categoryFooter,
        countryFooter
      ],
      page: { width: 794, height: 1123, margin: 20 },
      elements: []
    };

    const html = renderWithContext(
      layout,
      [
        { country: "BR", category: "B", name: "BR-B", valor: 20 },
        { country: "US", category: "C", name: "US-C", valor: 5 },
        { country: "BR", category: "A", name: "BR-A", valor: 10 },
        { country: "US", category: "A", name: "US-A", valor: 7 }
      ],
      { groups, variableDefinitions: [groupTotal] }
    );

    expect(html.indexOf("COUNTRY:US")).toBeLessThan(html.indexOf("COUNTRY:BR"));
    expect(html.indexOf("US-A")).toBeLessThan(html.indexOf("US-C"));
    expect(html.indexOf("BR-A")).toBeLessThan(html.indexOf("BR-B"));
    expect(html).toContain("TOTAL:12");
    expect(html).toContain("TOTAL:30");
  });
});

const DEFAULT_PAGE_CONFIG = {
  size: "A4" as const,
  orientation: "portrait" as const,
  unit: "px" as const,
  widthPx: 794,
  heightPx: 1123,
  marginTop: 20,
  marginRight: 20,
  marginBottom: 20,
  marginLeft: 20,
  gridSize: 8
};
