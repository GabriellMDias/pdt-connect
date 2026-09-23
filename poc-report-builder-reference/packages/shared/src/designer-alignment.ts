import type { ReportBandDefinition, ReportComponentDefinition, ReportPageConfig } from "./index";

export type ReportAlignmentAction =
  | "left"
  | "centerH"
  | "right"
  | "top"
  | "centerV"
  | "bottom"
  | "distributeH"
  | "distributeV";

export interface ReportComponentSelection {
  bandId: string;
  componentId: string;
}

export interface ReportDesignerAlignmentLayout {
  pageConfig: ReportPageConfig;
  bands: ReportBandDefinition[];
}

export interface ReportAlignmentResult<TLayout extends ReportDesignerAlignmentLayout> {
  layout: TLayout;
  changed: boolean;
  skippedLockedCount: number;
  blockedReason?: "differentBands";
}

export function areReportSelectionsAlignable(items: ReportComponentSelection[]): boolean {
  if (items.length <= 1) return true;
  const firstBandId = items[0]?.bandId;
  return Boolean(firstBandId && items.every((item) => item.bandId === firstBandId));
}

export function alignReportComponents<TLayout extends ReportDesignerAlignmentLayout>(
  layout: TLayout,
  items: ReportComponentSelection[],
  action: ReportAlignmentAction
): ReportAlignmentResult<TLayout> {
  if (items.length === 0) {
    return { layout, changed: false, skippedLockedCount: 0 };
  }

  if (!areReportSelectionsAlignable(items)) {
    return { layout, changed: false, skippedLockedCount: 0, blockedReason: "differentBands" };
  }

  const bandId = items[0].bandId;
  const selectedIds = new Set(items.map((item) => item.componentId));
  const band = layout.bands.find((candidate) => candidate.id === bandId);
  if (!band) {
    return { layout, changed: false, skippedLockedCount: 0 };
  }

  const selected = band.components.filter((component) => selectedIds.has(component.id));
  if (selected.length === 0) {
    return { layout, changed: false, skippedLockedCount: 0 };
  }

  const movable = selected.filter((component) => !component.locked);
  const skippedLockedCount = selected.length - movable.length;
  if (movable.length === 0) {
    return { layout, changed: false, skippedLockedCount };
  }

  const bandWidth = contentWidth(layout.pageConfig);
  const positions = selected.length === 1
    ? singleComponentAlignment(selected[0], action, bandWidth, band.height)
    : multipleComponentAlignment(selected, movable, action);

  if (positions.size === 0) {
    return { layout, changed: false, skippedLockedCount };
  }

  let changed = false;
  const nextBands = layout.bands.map((candidate) => {
    if (candidate.id !== band.id) return candidate;
    return {
      ...candidate,
      components: candidate.components.map((component) => {
        const patch = positions.get(component.id);
        if (!patch || component.locked) return component;
        const next = clampComponentToBand({ ...component, ...patch }, bandWidth, candidate.height);
        if (next.x !== component.x || next.y !== component.y || next.width !== component.width || next.height !== component.height) {
          changed = true;
        }
        return next;
      })
    };
  });

  return { layout: { ...layout, bands: nextBands }, changed, skippedLockedCount };
}

function singleComponentAlignment(
  component: ReportComponentDefinition,
  action: ReportAlignmentAction,
  bandWidth: number,
  bandHeight: number
): Map<string, Partial<ReportComponentDefinition>> {
  const patch: Partial<ReportComponentDefinition> = {};
  if (action === "left") patch.x = 0;
  if (action === "centerH") patch.x = (bandWidth - component.width) / 2;
  if (action === "right") patch.x = bandWidth - component.width;
  if (action === "top") patch.y = 0;
  if (action === "centerV") patch.y = (bandHeight - component.height) / 2;
  if (action === "bottom") patch.y = bandHeight - component.height;
  return Object.keys(patch).length > 0 ? new Map([[component.id, patch]]) : new Map();
}

function multipleComponentAlignment(
  selected: ReportComponentDefinition[],
  movable: ReportComponentDefinition[],
  action: ReportAlignmentAction
): Map<string, Partial<ReportComponentDefinition>> {
  const left = Math.min(...selected.map((component) => component.x));
  const right = Math.max(...selected.map((component) => component.x + component.width));
  const top = Math.min(...selected.map((component) => component.y));
  const bottom = Math.max(...selected.map((component) => component.y + component.height));
  const centerX = (left + right) / 2;
  const centerY = (top + bottom) / 2;
  const positions = new Map<string, Partial<ReportComponentDefinition>>();

  for (const component of movable) {
    if (action === "left") positions.set(component.id, { x: left });
    if (action === "centerH") positions.set(component.id, { x: centerX - component.width / 2 });
    if (action === "right") positions.set(component.id, { x: right - component.width });
    if (action === "top") positions.set(component.id, { y: top });
    if (action === "centerV") positions.set(component.id, { y: centerY - component.height / 2 });
    if (action === "bottom") positions.set(component.id, { y: bottom - component.height });
  }

  if (action === "distributeH") {
    return distribute(movable, "x");
  }

  if (action === "distributeV") {
    return distribute(movable, "y");
  }

  return positions;
}

function distribute(components: ReportComponentDefinition[], axis: "x" | "y"): Map<string, Partial<ReportComponentDefinition>> {
  if (components.length < 3) return new Map();
  const sizeKey = axis === "x" ? "width" : "height";
  const sorted = [...components].sort((a, b) => a[axis] - b[axis]);
  const start = sorted[0][axis];
  const end = sorted[sorted.length - 1][axis] + sorted[sorted.length - 1][sizeKey];
  const totalSize = sorted.reduce((sum, component) => sum + component[sizeKey], 0);
  const gap = (end - start - totalSize) / (sorted.length - 1);
  const positions = new Map<string, Partial<ReportComponentDefinition>>();
  let cursor = start;

  for (const component of sorted) {
    positions.set(component.id, { [axis]: cursor });
    cursor += component[sizeKey] + gap;
  }

  return positions;
}

function contentWidth(pageConfig: ReportPageConfig): number {
  return Math.max(0, pageConfig.widthPx - pageConfig.marginLeft - pageConfig.marginRight);
}

function clampComponentToBand(
  component: ReportComponentDefinition,
  bandWidth: number,
  bandHeight: number
): ReportComponentDefinition {
  const width = Math.max(1, Math.min(component.width, bandWidth));
  const height = Math.max(1, Math.min(component.height, bandHeight));
  return {
    ...component,
    width,
    height,
    x: Math.max(0, Math.min(component.x, bandWidth - width)),
    y: Math.max(0, Math.min(component.y, bandHeight - height))
  };
}
