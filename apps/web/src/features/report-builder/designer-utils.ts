import type {
  ComponentType,
  DesignerDocument,
  PageConfig,
  PageSize,
  ReportBand,
  ReportComponent,
  Selection,
} from "./types";

export const pagePresets: Record<
  Exclude<PageSize, "CUSTOM">,
  { widthPx: number; heightPx: number }
> = {
  A3: { widthPx: 1123, heightPx: 1587 },
  A4: { widthPx: 794, heightPx: 1123 },
  A5: { widthPx: 559, heightPx: 794 },
  LETTER: { widthPx: 816, heightPx: 1056 },
  LEGAL: { widthPx: 816, heightPx: 1344 },
};
export const componentLabels: Record<ComponentType, string> = {
  staticText: "Static Text",
  fieldText: "Field Text",
  parameterText: "Parameter Text",
  variableText: "Variable Text",
  image: "Image",
  line: "Line",
  rectangle: "Rectangle",
  table: "Table",
  richText: "Rich Text",
  pageNumber: "Page Number",
  dateTime: "Date/Time",
  barcode: "Barcode (placeholder)",
  chart: "Chart (placeholder)",
};
export const bandLabels: Record<string, string> = {
  title: "Title",
  pageHeader: "Page Header",
  columnHeader: "Column Header",
  detail: "Detail",
  columnFooter: "Column Footer",
  pageFooter: "Page Footer",
  summary: "Summary",
};
export const id = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
export const snap = (value: number, config: PageConfig) =>
  config.snapToGrid
    ? Math.round(value / Math.max(1, config.gridSize)) *
      Math.max(1, config.gridSize)
    : Math.round(value);

export type ComponentSelection = { bandId: string; componentId: string };

export function normalizeDesignerDocument(
  document: DesignerDocument,
): DesignerDocument {
  const bands = new Map(document.layout.bands.map((band) => [band.id, band]));
  return {
    ...document,
    groups: document.groups.map((group) => ({
      ...group,
      headerBand: bands.get(group.headerBand.id) ?? group.headerBand,
      footerBand: bands.get(group.footerBand.id) ?? group.footerBand,
    })),
    layout: {
      ...document.layout,
      pageConfig: document.pageConfig,
      componentGroups: (document.layout.componentGroups ?? []).flatMap(
        (group) => {
          const components = bands.get(group.bandId)?.components ?? [];
          const members = components.filter((component) =>
            group.componentIds.includes(component.id),
          );
          return members.length < 2
            ? []
            : [
                {
                  ...group,
                  componentIds: members.map((component) => component.id),
                  locked: members.every((component) => component.locked),
                  visible: members.some((component) => component.visible),
                },
              ];
        },
      ),
    },
  };
}

export interface DesignerHistory {
  document: DesignerDocument | null;
  past: DesignerDocument[];
  future: DesignerDocument[];
  saved: string;
}
export const initialDesignerHistory: DesignerHistory = {
  document: null,
  past: [],
  future: [],
  saved: "",
};
export type DesignerHistoryAction =
  | { type: "load" | "commit"; document: DesignerDocument }
  | { type: "saved"; document: DesignerDocument }
  | { type: "reset" | "undo" | "redo" };

export function designerHistoryReducer(
  state: DesignerHistory,
  action: DesignerHistoryAction,
): DesignerHistory {
  if (action.type === "reset") return initialDesignerHistory;
  if (action.type === "saved")
    return { ...state, saved: JSON.stringify(action.document) };
  if (action.type === "load" || action.type === "commit") {
    const document = normalizeDesignerDocument(action.document);
    const serialized = JSON.stringify(document);
    if (action.type === "load")
      return { document, past: [], future: [], saved: serialized };
    if (serialized === JSON.stringify(state.document)) return state;
    return {
      ...state,
      document,
      past: state.document ? [...state.past.slice(-79), state.document] : [],
      future: [],
    };
  }
  if (action.type === "undo") {
    const document = state.past.at(-1);
    if (!document || !state.document) return state;
    return {
      ...state,
      document,
      past: state.past.slice(0, -1),
      future: [state.document, ...state.future],
    };
  }
  const document = state.future[0];
  if (!document || !state.document) return state;
  return {
    ...state,
    document,
    past: [...state.past.slice(-79), state.document],
    future: state.future.slice(1),
  };
}

export function componentText(component: ReportComponent): string {
  return String(
    component.type === "staticText" || component.type === "richText"
      ? (component.props.content ?? "")
      : (component.props.expression ?? component.props.content ?? ""),
  );
}

export function orderedBands(document: DesignerDocument): ReportBand[] {
  const byType = (type: string) =>
    document.layout.bands.filter((band) => band.type === type);
  const groupBand = (
    group: DesignerDocument["groups"][number],
    side: "headerBand" | "footerBand",
  ) =>
    document.layout.bands.find((band) => band.id === group[side].id) ??
    group[side];
  const groups = document.groups.filter((group) => group.enabled);
  return [
    ...["title", "pageHeader", "columnHeader"].flatMap(byType),
    ...groups.map((group) => groupBand(group, "headerBand")),
    ...byType("detail"),
    ...[...groups].reverse().map((group) => groupBand(group, "footerBand")),
    ...["summary", "columnFooter", "pageFooter"].flatMap(byType),
  ];
}

export function boundedComponent(
  component: ReportComponent,
  band: ReportBand,
  config: PageConfig,
): ReportComponent {
  const width = Math.max(
    1,
    Math.min(
      component.width,
      config.widthPx - config.marginLeft - config.marginRight,
    ),
  );
  const height = Math.max(1, Math.min(component.height, band.height));
  return {
    ...component,
    width,
    height,
    x: Math.max(
      0,
      Math.min(
        component.x,
        config.widthPx - config.marginLeft - config.marginRight - width,
      ),
    ),
    y: Math.max(0, Math.min(component.y, band.height - height)),
  };
}

export function moveComponents(
  document: DesignerDocument,
  selections: ComponentSelection[],
  dx: number,
  dy: number,
): DesignerDocument {
  const movable = selections.flatMap((item) => {
    const band = document.layout.bands.find(
      (candidate) => candidate.id === item.bandId,
    );
    const component = band?.components.find(
      (candidate) => candidate.id === item.componentId,
    );
    return band && component && !component.locked ? [{ band, component }] : [];
  });
  if (!movable.length) return document;
  const contentWidth =
    document.pageConfig.widthPx -
    document.pageConfig.marginLeft -
    document.pageConfig.marginRight;
  const x = Math.max(
    -Math.min(...movable.map(({ component }) => component.x)),
    Math.min(
      dx,
      ...movable.map(({ component }) =>
        Math.max(0, contentWidth - component.x - component.width),
      ),
    ),
  );
  const y = Math.max(
    -Math.min(...movable.map(({ component }) => component.y)),
    Math.min(
      dy,
      ...movable.map(({ band, component }) =>
        Math.max(0, band.height - component.y - component.height),
      ),
    ),
  );
  return movable.reduce(
    (next, { band, component }) =>
      updateComponent(next, band.id, component.id, {
        x: component.x + x,
        y: component.y + y,
      }),
    document,
  );
}

export type ComponentSnap = {
  dx: number;
  dy: number;
  xGuide?: number;
  yGuide?: number;
};

/**
 * Snaps a moving component (or a selection from one Band) to nearby edges and
 * centers. Horizontal guides are shared by every Band, while vertical guides
 * are local to the source Band because each Band has its own coordinate space.
 */
export function snapComponentMove(
  document: DesignerDocument,
  selections: ComponentSelection[],
  dx: number,
  dy: number,
  tolerance = 6,
): ComponentSnap {
  const movable = selections.flatMap((item) => {
    const band = document.layout.bands.find(
      (candidate) => candidate.id === item.bandId,
    );
    const component = band?.components.find(
      (candidate) => candidate.id === item.componentId,
    );
    return band && component && !component.locked ? [{ band, component }] : [];
  });
  if (!movable.length) return { dx, dy };

  const selectedIds = new Set(movable.map(({ component }) => component.id));
  const sourceBandId = movable[0].band.id;
  const minX = Math.min(...movable.map(({ component }) => component.x));
  const maxX = Math.max(
    ...movable.map(({ component }) => component.x + component.width),
  );
  const minY = Math.min(...movable.map(({ component }) => component.y));
  const maxY = Math.max(
    ...movable.map(({ component }) => component.y + component.height),
  );
  const contentWidth =
    document.pageConfig.widthPx -
    document.pageConfig.marginLeft -
    document.pageConfig.marginRight;
  const xTargets = [0, contentWidth];
  for (const band of document.layout.bands)
    for (const component of band.components) {
      if (band.id === sourceBandId && selectedIds.has(component.id)) continue;
      xTargets.push(
        component.x,
        component.x + component.width / 2,
        component.x + component.width,
      );
    }
  const yTargets = [0, movable[0].band.height];
  for (const component of movable[0].band.components) {
    if (selectedIds.has(component.id)) continue;
    yTargets.push(
      component.y,
      component.y + component.height / 2,
      component.y + component.height,
    );
  }
  const nearest = (edges: number[], targets: number[]) => {
    let result: { adjustment: number; guide: number; distance: number } | null =
      null;
    for (const edge of edges)
      for (const target of targets) {
        const distance = Math.abs(target - edge);
        if (distance <= tolerance && (!result || distance < result.distance))
          result = { adjustment: target - edge, guide: target, distance };
      }
    return result;
  };
  const x = nearest([minX + dx, (minX + maxX) / 2 + dx, maxX + dx], xTargets);
  const y = nearest([minY + dy, (minY + maxY) / 2 + dy, maxY + dy], yTargets);
  return {
    dx: dx + (x?.adjustment ?? 0),
    dy: dy + (y?.adjustment ?? 0),
    ...(x ? { xGuide: x.guide } : {}),
    ...(y ? { yGuide: y.guide } : {}),
  };
}

/** Move selected components from one Band to another, preserving their group. */
export function moveComponentsToBand(
  document: DesignerDocument,
  selections: ComponentSelection[],
  targetBandId: string,
  dx: number,
  dy: number,
  config = document.pageConfig,
): DesignerDocument {
  if (
    !selections.length ||
    !selections.every((item) => item.bandId === selections[0].bandId)
  )
    return document;
  const sourceBandId = selections[0].bandId;
  if (sourceBandId === targetBandId)
    return moveComponents(document, selections, dx, dy);
  const source = document.layout.bands.find((band) => band.id === sourceBandId);
  const target = document.layout.bands.find((band) => band.id === targetBandId);
  if (!source || !target) return document;
  const ids = new Set(selections.map((item) => item.componentId));
  const moving = source.components.filter(
    (component) => ids.has(component.id) && !component.locked,
  );
  if (!moving.length) return document;
  const movedIds = new Set(moving.map((component) => component.id));
  const components = moving.map((component) =>
    boundedComponent(
      { ...component, x: component.x + dx, y: component.y + dy },
      target,
      config,
    ),
  );
  const componentGroups = (document.layout.componentGroups ?? []).map(
    (group) =>
      group.bandId !== sourceBandId ||
      !group.componentIds.some((id) => movedIds.has(id))
        ? group
        : group.componentIds.every((id) => movedIds.has(id))
          ? { ...group, bandId: targetBandId }
          : {
              ...group,
              componentIds: group.componentIds.filter(
                (id) => !movedIds.has(id),
              ),
            },
  );
  return normalizeDesignerDocument({
    ...document,
    layout: {
      ...document.layout,
      componentGroups,
      bands: document.layout.bands.map((band) =>
        band.id === sourceBandId
          ? {
              ...band,
              components: band.components.filter(
                (component) => !movedIds.has(component.id),
              ),
            }
          : band.id === targetBandId
            ? { ...band, components: [...band.components, ...components] }
            : band,
      ),
    },
  });
}

export function createComponent(
  type: ComponentType,
  x = 16,
  y = 16,
): ReportComponent {
  const textual = ![
    "line",
    "rectangle",
    "image",
    "table",
    "barcode",
    "chart",
  ].includes(type);
  const content =
    type === "staticText"
      ? "Texto"
      : type === "richText"
        ? "<b>Texto rico</b>"
        : type === "pageNumber"
          ? "$PAGE_NUMBER / $TOTAL_PAGES"
          : type === "dateTime"
            ? "$NOW"
            : "";
  return {
    id: id("component"),
    type,
    x,
    y,
    width: type === "line" ? 160 : type === "table" ? 320 : 140,
    height: type === "line" ? 2 : type === "table" ? 100 : 32,
    zIndex: 1,
    locked: false,
    visible: true,
    style: {
      fontFamily: "Arial",
      fontSize: 12,
      fontWeight: "normal",
      fontStyle: "normal",
      textDecoration: "none",
      color: "#17201c",
      backgroundColor: "transparent",
      textAlign: "left",
      verticalAlign: "middle",
      padding: 4,
      borderWidth: 0,
      borderStyle: "solid",
      borderColor: "#647067",
      overflow: "hidden",
    },
    props: {
      content,
      blankWhenNull: false,
      removeLineWhenBlank: false,
      mode: textual ? "transparent" : "opaque",
    },
  };
}
export function componentAt(
  document: DesignerDocument,
  selection: Selection,
): ReportComponent | undefined {
  return selection.kind === "component"
    ? document.layout.bands
        .find((b) => b.id === selection.bandId)
        ?.components.find((c) => c.id === selection.componentId)
    : undefined;
}
export function updateComponent(
  document: DesignerDocument,
  bandId: string,
  componentId: string,
  patch: Partial<ReportComponent>,
): DesignerDocument {
  return {
    ...document,
    layout: {
      ...document.layout,
      bands: document.layout.bands.map((b) =>
        b.id === bandId
          ? {
              ...b,
              components: b.components.map((c) =>
                c.id === componentId ? { ...c, ...patch } : c,
              ),
            }
          : b,
      ),
    },
  };
}
export function updateBand(
  document: DesignerDocument,
  bandId: string,
  patch: Partial<ReportBand>,
): DesignerDocument {
  return {
    ...document,
    layout: {
      ...document.layout,
      bands: document.layout.bands.map((b) =>
        b.id === bandId ? { ...b, ...patch } : b,
      ),
    },
  };
}
export type AlignAction =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom"
  | "distributeH"
  | "distributeV"
  | "sameWidth"
  | "sameHeight"
  | "sameSize";
export function alignComponents(
  document: DesignerDocument,
  selections: Array<{ bandId: string; componentId: string }>,
  action: AlignAction,
): DesignerDocument {
  if (
    !selections.length ||
    !selections.every((item) => item.bandId === selections[0].bandId)
  )
    return document;
  const band = document.layout.bands.find((b) => b.id === selections[0].bandId);
  if (!band) return document;
  const ids = new Set(selections.map((s) => s.componentId));
  const selected = band.components.filter((c) => ids.has(c.id));
  if (!selected.length) return document;
  const left = Math.min(...selected.map((c) => c.x)),
    right = Math.max(...selected.map((c) => c.x + c.width)),
    top = Math.min(...selected.map((c) => c.y)),
    bottom = Math.max(...selected.map((c) => c.y + c.height));
  const sorted = [...selected].sort((a, b) =>
    action === "distributeH" ? a.x - b.x : a.y - b.y,
  );
  const first = selected[0];
  const start = action === "distributeH" ? sorted[0].x : sorted[0].y;
  const extent =
    action === "distributeH"
      ? sorted.at(-1)!.x + sorted.at(-1)!.width
      : sorted.at(-1)!.y + sorted.at(-1)!.height;
  const total = sorted.reduce(
    (s, c) => s + (action === "distributeH" ? c.width : c.height),
    0,
  );
  const gap =
    sorted.length > 1 ? (extent - start - total) / (sorted.length - 1) : 0;
  const positions = new Map<string, number>();
  let cursor = start;
  for (const component of sorted) {
    positions.set(component.id, cursor);
    cursor +=
      (action === "distributeH" ? component.width : component.height) + gap;
  }
  const single = selected.length === 1;
  const contentWidth =
    document.pageConfig.widthPx -
    document.pageConfig.marginLeft -
    document.pageConfig.marginRight;
  const changed = band.components.map((c) => {
    if (!ids.has(c.id) || c.locked) return c;
    let patch: Partial<ReportComponent> = {};
    if (action === "left") patch.x = single ? 0 : left;
    if (action === "center")
      patch.x = single
        ? (contentWidth - c.width) / 2
        : (left + right - c.width) / 2;
    if (action === "right")
      patch.x = single ? contentWidth - c.width : right - c.width;
    if (action === "top") patch.y = single ? 0 : top;
    if (action === "middle")
      patch.y = single
        ? (band.height - c.height) / 2
        : (top + bottom - c.height) / 2;
    if (action === "bottom")
      patch.y = single ? band.height - c.height : bottom - c.height;
    if (action === "sameWidth" || action === "sameSize")
      patch.width = first.width;
    if (action === "sameHeight" || action === "sameSize")
      patch.height = first.height;
    if (action === "distributeH" || action === "distributeV") {
      const pos = positions.get(c.id)!;
      patch = action === "distributeH" ? { x: pos } : { y: pos };
    }
    return { ...c, ...patch };
  });
  return updateBand(document, band.id, { components: changed });
}
export function setPagePreset(
  config: PageConfig,
  size: PageSize,
  orientation: PageConfig["orientation"],
): PageConfig {
  const base =
    size === "CUSTOM"
      ? { widthPx: config.widthPx, heightPx: config.heightPx }
      : pagePresets[size];
  const portrait = {
    widthPx: Math.min(base.widthPx, base.heightPx),
    heightPx: Math.max(base.widthPx, base.heightPx),
  };
  return {
    ...config,
    size,
    orientation,
    ...(orientation === "portrait"
      ? portrait
      : { widthPx: portrait.heightPx, heightPx: portrait.widthPx }),
  };
}
export function validateExpression(expression?: string | null): string | null {
  if (!expression?.trim()) return null;
  const scrubbed = expression
    .replace(/\$[FPV]\{[A-Za-z_][A-Za-z0-9_]*\}/g, "true")
    .replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, "true")
    .replace(/\b(?:true|false|null)\b|-?\d+(?:\.\d+)?/g, "true")
    .replace(/\btrue\b/g, "")
    .replace(/==|!=|>=|<=|&&|\|\||>|<|!|\(|\)|\s/g, "");
  return scrubbed
    ? "Use apenas $F{}, $P{}, $V{}, comparações, &&, ||, ! e parênteses."
    : null;
}
