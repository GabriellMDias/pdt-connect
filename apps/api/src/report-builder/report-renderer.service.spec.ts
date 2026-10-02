import { BadRequestException } from "@nestjs/common";
import { ReportExpressionService } from "./report-expression.service";
import type { ReportBandDefinition } from "./report-layout.types";
import {
  ReportRendererService,
  parseAllowedImageHosts,
  sanitizeImageUrl,
} from "./report-renderer.service";

const page = {
  size: "CUSTOM" as const,
  orientation: "portrait" as const,
  widthPx: 300,
  heightPx: 220,
  marginTop: 10,
  marginRight: 10,
  marginBottom: 10,
  marginLeft: 10,
};

describe("ReportRendererService", () => {
  const service = new ReportRendererService(new ReportExpressionService());

  function renderBands(bands: ReportBandDefinition[], includeDetail = true) {
    const detail = bands.find((band) => band.type === "detail")!;
    return service.render({
      reportName: "Teste",
      pageConfig: page,
      layout: { bands },
      fields: [],
      parameters: {},
      variableDefinitions: [],
      reportVariables: {},
      groups: [],
      rows: includeDetail ? [{}] : [],
      blocks: includeDetail
        ? [{ band: detail, row: {}, rows: [{}], variables: {} }]
        : [],
    });
  }

  it("does not reserve space for conditionally hidden fixed bands", () => {
    const result = renderBands([
      {
        id: "pageHeader",
        type: "pageHeader",
        height: 100,
        printWhenExpression: "false",
        components: [],
      },
      { id: "detail", type: "detail", height: 150, components: [] },
    ]);
    expect(result.pageCount).toBe(1);
    expect(result.html).not.toContain('data-band="pageHeader"');
  });

  it("does not reserve column bands on pages without data", () => {
    const result = renderBands(
      [
        {
          id: "columnHeader",
          type: "columnHeader",
          height: 60,
          components: [],
        },
        { id: "title", type: "title", height: 150, components: [] },
        { id: "detail", type: "detail", height: 50, components: [] },
      ],
      false,
    );
    expect(result.pageCount).toBe(1);
    expect(result.html).not.toContain('data-band="columnHeader"');
  });

  it("shows an empty-state message under the page header only when the query has no rows", () => {
    const bands: ReportBandDefinition[] = [
      {
        id: "pageHeader",
        type: "pageHeader",
        height: 30,
        components: [
          {
            id: "heading",
            type: "staticText",
            x: 0,
            y: 0,
            width: 200,
            height: 25,
            zIndex: 0,
            props: { content: "Cupons Pendentes de Transmissão" },
          },
        ],
      },
      { id: "detail", type: "detail", height: 50, components: [] },
    ];
    const empty = renderBands(bands, false);
    expect(empty.pageCount).toBe(1);
    expect(empty.html).toContain("Cupons Pendentes de Transmissão");
    expect(empty.html).toContain("Nenhum registro encontrado.");
    expect(empty.html).not.toContain('data-band="detail"');
    expect(renderBands(bands).html).not.toContain(
      "Nenhum registro encontrado.",
    );
  });

  it("moves the first detail to a new page when its column bands no longer fit", () => {
    const result = renderBands([
      { id: "columnHeader", type: "columnHeader", height: 60, components: [] },
      { id: "title", type: "title", height: 180, components: [] },
      { id: "detail", type: "detail", height: 50, components: [] },
    ]);
    expect(result.pageCount).toBe(2);
    expect(result.html.match(/data-band="columnHeader"/g)).toHaveLength(1);
  });

  it("paginates details, repeats fixed bands and escapes field values", () => {
    const detail: ReportBandDefinition = {
      id: "detail",
      type: "detail",
      height: 70,
      components: [
        {
          id: "name",
          type: "fieldText" as const,
          x: 0,
          y: 0,
          width: 100,
          height: 20,
          zIndex: 1,
          props: { expression: "$F{name}" },
        },
      ],
    };
    const result = service.render({
      reportName: "Teste",
      pageConfig: page,
      layout: {
        bands: [
          {
            id: "pageHeader",
            type: "pageHeader",
            height: 20,
            components: [
              {
                id: "header",
                type: "staticText",
                x: 0,
                y: 0,
                width: 100,
                height: 20,
                zIndex: 1,
                props: { content: "Cabeçalho" },
              },
            ],
          },
          detail,
          { id: "pageFooter", type: "pageFooter", height: 20, components: [] },
        ],
      },
      fields: [{ name: "name", label: "Nome", type: "TEXT" }],
      parameters: {},
      variableDefinitions: [],
      reportVariables: {},
      groups: [],
      rows: [
        { name: "<script>alert(1)</script>" },
        { name: "B" },
        { name: "C" },
      ],
      blocks: [
        {
          band: detail,
          row: { name: "<script>alert(1)</script>" },
          rows: [],
          variables: {},
        },
        { band: detail, row: { name: "B" }, rows: [], variables: {} },
        { band: detail, row: { name: "C" }, rows: [], variables: {} },
      ],
    });

    expect(result.pageCount).toBe(2);
    expect(result.html.match(/Cabeçalho/g)).toHaveLength(2);
    expect(result.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(result.html).not.toContain("<script>alert(1)</script>");
  });

  it("fails explicitly when an absolute band cannot fit", () => {
    const detail: ReportBandDefinition = {
      id: "detail",
      type: "detail",
      height: 500,
      components: [],
    };
    expect(() =>
      service.render({
        reportName: "Teste",
        pageConfig: page,
        layout: { bands: [detail] },
        fields: [],
        parameters: {},
        variableDefinitions: [],
        reportVariables: {},
        groups: [],
        rows: [{}],
        blocks: [{ band: detail, row: {}, rows: [{}], variables: {} }],
      }),
    ).toThrow(BadRequestException);
  });

  it("blocks local and unsafe image protocols", () => {
    expect(sanitizeImageUrl("http://example.com/a.png")).toBe("");
    expect(sanitizeImageUrl("https://127.0.0.1/a.png")).toBe("");
    expect(sanitizeImageUrl("https://[::1]/a.png")).toBe("");
    expect(sanitizeImageUrl("https://example.com/a.png")).toBe("");
    expect(sanitizeImageUrl("https://example.com/a.png", ["example.com"])).toBe(
      "https://example.com/a.png",
    );
    expect(
      sanitizeImageUrl("https://other.example/a.png", ["example.com"]),
    ).toBe("");
    expect(
      parseAllowedImageHosts("EXAMPLE.com,localhost,127.0.0.1,example.com"),
    ).toEqual(["example.com"]);
  });

  it("rejects reports that exceed the configured rendered-page limit", () => {
    const limited = new ReportRendererService(new ReportExpressionService(), {
      get: jest.fn((key: string) =>
        key === "REPORT_MAX_RENDERED_PAGES" ? 1 : undefined,
      ),
    } as never);
    const detail: ReportBandDefinition = {
      id: "detail",
      type: "detail",
      height: 120,
      components: [],
    };
    expect(() =>
      limited.render({
        reportName: "Grande",
        pageConfig: page,
        layout: { bands: [detail] },
        fields: [],
        parameters: {},
        variableDefinitions: [],
        reportVariables: {},
        groups: [],
        rows: [{}, {}],
        blocks: [
          { band: detail, row: {}, rows: [{}], variables: {} },
          { band: detail, row: {}, rows: [{}], variables: {} },
        ],
      }),
    ).toThrow("limite de 1 páginas");
  });
});
