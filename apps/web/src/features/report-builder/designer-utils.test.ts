import assert from "node:assert/strict";
import test from "node:test";
import {
  alignComponents,
  boundedComponent,
  componentText,
  createComponent,
  designerHistoryReducer,
  initialDesignerHistory,
  moveComponents,
  moveComponentsToBand,
  normalizeDesignerDocument,
  orderedBands,
  setPagePreset,
  snap,
  snapComponentMove,
  updateBand,
  updateComponent,
  validateExpression,
} from "./designer-utils.ts";
import type { DesignerDocument, ReportBand, ReportComponent } from "./types.ts";

function component(id: string, x = 0, y = 0): ReportComponent {
  return { ...createComponent("staticText", x, y), id, width: 20, height: 10 };
}
function fixture(): DesignerDocument {
  const pageConfig = {
    size: "A4" as const,
    orientation: "portrait" as const,
    widthPx: 200,
    heightPx: 300,
    marginTop: 10,
    marginRight: 10,
    marginBottom: 10,
    marginLeft: 10,
    gridSize: 8,
    showGrid: true,
    snapToGrid: true,
    showGuides: true,
    showRulers: false,
  };
  return {
    sqlText: "SELECT 1",
    pageConfig,
    layout: {
      schemaVersion: 1,
      pageConfig,
      bands: [
        {
          id: "detail",
          type: "detail",
          height: 100,
          enabled: true,
          components: [
            component("a", 10, 10),
            component("b", 40, 40),
            component("c", 100, 70),
          ],
        },
      ],
      componentGroups: [],
    },
    parameters: [],
    fields: [],
    variables: [],
    groups: [],
  };
}
const selections = ["a", "b", "c"].map((componentId) => ({
  bandId: "detail",
  componentId,
}));

test("undo and redo are pure and restore the saved document without a false dirty state", () => {
  const loaded = designerHistoryReducer(initialDesignerHistory, {
    type: "load",
    document: fixture(),
  });
  const edited = updateComponent(loaded.document!, "detail", "a", { x: 30 });
  const changed = designerHistoryReducer(loaded, {
    type: "commit",
    document: edited,
  });
  const snapshot = structuredClone(changed);
  const undone = designerHistoryReducer(changed, { type: "undo" });
  assert.deepEqual(designerHistoryReducer(changed, { type: "undo" }), undone);
  assert.deepEqual(changed, snapshot);
  assert.equal(JSON.stringify(undone.document), undone.saved);
  assert.equal(undone.future.length, 1);
  const redone = designerHistoryReducer(undone, { type: "redo" });
  assert.deepEqual(redone.document, edited);
  assert.equal(redone.past.length, 1);
  assert.equal(redone.future.length, 0);
});

test("save acknowledgement preserves edits made while a request was pending", () => {
  let state = designerHistoryReducer(initialDesignerHistory, {
    type: "load",
    document: fixture(),
  });
  const sent = updateComponent(state.document!, "detail", "a", { x: 35 });
  state = designerHistoryReducer(state, { type: "commit", document: sent });
  const latest = updateComponent(state.document!, "detail", "a", { x: 45 });
  state = designerHistoryReducer(state, { type: "commit", document: latest });
  state = designerHistoryReducer(state, { type: "saved", document: sent });
  assert.deepEqual(state.document, latest);
  assert.notEqual(JSON.stringify(state.document), state.saved);
  state = designerHistoryReducer(state, { type: "undo" });
  assert.equal(JSON.stringify(state.document), state.saved);
});

test("new edits invalidate redo; unchanged edits do not add history; loading a new report resets history", () => {
  let state = designerHistoryReducer(initialDesignerHistory, {
    type: "load",
    document: fixture(),
  });
  assert.equal(
    designerHistoryReducer(state, {
      type: "commit",
      document: state.document!,
    }),
    state,
  );
  state = designerHistoryReducer(state, {
    type: "commit",
    document: updateComponent(state.document!, "detail", "a", { x: 35 }),
  });
  state = designerHistoryReducer(state, { type: "undo" });
  state = designerHistoryReducer(state, {
    type: "commit",
    document: updateComponent(state.document!, "detail", "a", { y: 25 }),
  });
  assert.equal(state.future.length, 0);
  state = designerHistoryReducer(state, {
    type: "load",
    document: { ...fixture(), sqlText: "SELECT 2" },
  });
  assert.equal(state.past.length, 0);
  assert.equal(state.future.length, 0);
  assert.equal(JSON.stringify(state.document), state.saved);
});

test("horizontal and vertical distribution preserve outer components and spread intermediate components", () => {
  const document = fixture();
  document.layout.bands[0].components.reverse();
  const horizontal = alignComponents(document, selections, "distributeH");
  const vertical = alignComponents(document, selections, "distributeV");
  assert.deepEqual(
    horizontal.layout.bands[0].components.map((item) => [item.id, item.x]),
    [
      ["c", 100],
      ["b", 55],
      ["a", 10],
    ],
  );
  assert.deepEqual(
    vertical.layout.bands[0].components.map((item) => [item.id, item.y]),
    [
      ["c", 70],
      ["b", 40],
      ["a", 10],
    ],
  );
  assert.equal(
    document.layout.bands[0].components.find((item) => item.id === "b")!.x,
    40,
  );
});

test("alignment preserves locked components and rejects selections from different bands", () => {
  const document = updateComponent(fixture(), "detail", "b", { locked: true });
  const aligned = alignComponents(document, selections, "left");
  assert.equal(aligned.layout.bands[0].components[1].x, 40);
  assert.equal(aligned.layout.bands[0].components[2].x, 10);
  assert.equal(
    alignComponents(
      document,
      [...selections, { bandId: "other", componentId: "x" }],
      "left",
    ),
    document,
  );
});

test("moving a selection respects all band edges and preserves member spacing", () => {
  const document = fixture();
  const left = moveComponents(document, selections, -100, -100);
  assert.deepEqual(
    left.layout.bands[0].components.map((item) => [item.x, item.y]),
    [
      [0, 0],
      [30, 30],
      [90, 60],
    ],
  );
  const right = moveComponents(document, selections, 500, 500);
  assert.deepEqual(
    right.layout.bands[0].components.map((item) => [item.x, item.y]),
    [
      [70, 30],
      [100, 60],
      [160, 90],
    ],
  );
});

test("moving ignores locked and deleted selections without crashing", () => {
  const document = updateComponent(fixture(), "detail", "a", { locked: true });
  const changed = moveComponents(
    document,
    [...selections, { bandId: "deleted", componentId: "missing" }],
    5,
    5,
  );
  assert.deepEqual(
    changed.layout.bands[0].components.map((item) => [item.x, item.y]),
    [
      [10, 10],
      [45, 45],
      [105, 75],
    ],
  );
});

test("component snapping uses edges and centers from other Bands", () => {
  const document = fixture();
  document.layout.bands.push({
    id: "column-header",
    type: "columnHeader",
    height: 30,
    enabled: true,
    components: [component("header", 80, 5)],
  });
  const result = snapComponentMove(
    document,
    [{ bandId: "detail", componentId: "a" }],
    68,
    0,
  );
  assert.equal(result.dx, 70);
  assert.equal(result.xGuide, 80);
  assert.equal(result.dy, 0);
});

test("moving a component between Bands preserves geometry and group metadata", () => {
  const document = fixture();
  document.layout.bands.push({
    id: "column-header",
    type: "columnHeader",
    height: 30,
    enabled: true,
    components: [],
  });
  document.layout.componentGroups = [
    {
      id: "group",
      name: "Group",
      bandId: "detail",
      componentIds: ["a", "b"],
      locked: false,
      visible: true,
    },
  ];
  const moved = moveComponentsToBand(
    document,
    [{ bandId: "detail", componentId: "a" }],
    "column-header",
    20,
    5,
  );
  assert.equal(
    moved.layout.bands
      .find((band) => band.id === "detail")!
      .components.some((item) => item.id === "a"),
    false,
  );
  assert.deepEqual(
    moved.layout.bands
      .find((band) => band.id === "column-header")!
      .components.map((item) => [item.id, item.x, item.y]),
    [["a", 30, 15]],
  );
  assert.equal(moved.layout.componentGroups.length, 0);
});

test("drop, duplicate and paste geometry fits the paper content and band, including small bands", () => {
  const document = fixture();
  const band = { ...document.layout.bands[0], height: 8 };
  const bounded = boundedComponent(
    createComponent("table", 179, 7),
    band,
    document.pageConfig,
  );
  assert.equal(bounded.width, 180);
  assert.equal(bounded.height, 8);
  assert.equal(bounded.x, 0);
  assert.equal(bounded.y, 0);
  assert.equal(
    boundedComponent(
      { ...bounded, width: 0, height: 0 },
      band,
      document.pageConfig,
    ).width,
    1,
  );
});

test("group metadata is pruned after member or band removal and reflects member locks", () => {
  const document = fixture();
  document.layout.componentGroups = [
    {
      id: "group",
      name: "Group",
      bandId: "detail",
      componentIds: ["a", "b", "missing"],
      locked: false,
      visible: true,
    },
  ];
  const locked = updateComponent(
    updateComponent(document, "detail", "a", { locked: true, visible: false }),
    "detail",
    "b",
    { locked: true, visible: false },
  );
  const normalized = normalizeDesignerDocument(locked);
  assert.deepEqual(normalized.layout.componentGroups[0], {
    id: "group",
    name: "Group",
    bandId: "detail",
    componentIds: ["a", "b"],
    locked: true,
    visible: false,
  });
  const deleted = updateBand(normalized, "detail", {
    components: normalized.layout.bands[0].components.filter(
      (item) => item.id !== "a",
    ),
  });
  assert.equal(
    normalizeDesignerDocument(deleted).layout.componentGroups.length,
    0,
  );
  assert.equal(
    normalizeDesignerDocument({
      ...normalized,
      layout: { ...normalized.layout, bands: [] },
    }).layout.componentGroups.length,
    0,
  );
});

test("group bands appear around detail in nested order and use canonical edited bands", () => {
  const document = fixture();
  const band = (id: string, type: ReportBand["type"]): ReportBand => ({
    id,
    type,
    height: 20,
    enabled: true,
    components: [],
  });
  for (const name of ["outer", "inner"]) {
    const header = band(`${name}-header`, `groupHeader:${name}`);
    const footer = band(`${name}-footer`, `groupFooter:${name}`);
    document.groups.push({
      id: name,
      name,
      fieldName: "name",
      sortDirection: "asc",
      enabled: true,
      headerBand: header,
      footerBand: footer,
    });
    document.layout.bands.push(header, footer);
  }
  document.layout.bands.push(band("title", "title"));
  const updated = normalizeDesignerDocument(
    updateBand(document, "outer-header", { height: 47 }),
  );
  assert.equal(updated.groups[0].headerBand.height, 47);
  assert.deepEqual(
    orderedBands(updated).map((item) => item.id),
    [
      "title",
      "outer-header",
      "inner-header",
      "detail",
      "inner-footer",
      "outer-footer",
    ],
  );
  updated.groups[1].enabled = false;
  assert.deepEqual(
    orderedBands(updated).map((item) => item.id),
    ["title", "outer-header", "detail", "outer-footer"],
  );
});

test("field, parameter and variable text displays the edited expression despite legacy empty content", () => {
  for (const type of [
    "fieldText",
    "parameterText",
    "variableText",
    "pageNumber",
    "dateTime",
  ] as const) {
    const item = createComponent(type);
    item.props.expression = "$F{total}";
    assert.equal(componentText(item), "$F{total}");
  }
  const text = createComponent("staticText");
  text.props.expression = "ignored";
  assert.equal(componentText(text), "Texto");
});

test("page dimensions are preset pixels independent of zoom; snap handles fractional coordinates", () => {
  const config = fixture().pageConfig;
  const landscape = setPagePreset(config, "A4", "landscape");
  assert.equal(landscape.widthPx, 1123);
  assert.equal(landscape.heightPx, 794);
  for (const zoom of [0.25, 0.85, 1.25, 2])
    assert.equal(snap((43 * zoom) / zoom, config), 40);
  assert.equal(snap(42.6, { ...config, snapToGrid: false }), 43);
  assert.equal(Number.isFinite(snap(10, { ...config, gridSize: 0 })), true);
});

test("valid print conditions no longer show a false expression error", () => {
  for (const expression of [
    "",
    "true",
    "$F{total} >= 1 && $P{active} == true",
    '!($V{count} == 0) || $F{name} == "Loja"',
  ]) {
    assert.equal(validateExpression(expression), null);
  }
  assert.ok(validateExpression("window.alert(1)"));
  assert.ok(validateExpression("$F{total}.toString()"));
});
