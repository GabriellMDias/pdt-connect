import type { Component } from "./api";

export const DASHBOARD_COLUMNS = 12;
export const DASHBOARD_COLUMN_WIDTH = 80;
export const DASHBOARD_CANVAS_WIDTH =
  DASHBOARD_COLUMNS * DASHBOARD_COLUMN_WIDTH;
export const DASHBOARD_ROW_SNAP = 10;

type Geometry = Pick<Component, "x" | "y" | "width" | "height">;

// Persist horizontal geometry in columns; only the rendered pixels depend on
// the workspace width. Zoom is a display transform, never persisted geometry.
export function dashboardColumnWidth(canvasWidth: number) {
  return Math.max(1, canvasWidth) / DASHBOARD_COLUMNS;
}

export function geometryToPixels(geometry: Geometry, canvasWidth: number) {
  const columnWidth = dashboardColumnWidth(canvasWidth);
  return {
    x: geometry.x * columnWidth,
    y: geometry.y,
    width: geometry.width * columnWidth,
    height: geometry.height,
  };
}

export function canvasPointFromClient(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, "left" | "top">,
  scale = 1,
) {
  return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
}

export function clampGeometry(
  geometry: Pick<Component, "x" | "y" | "width" | "height">,
) {
  const integer = (value: number, fallback: number) =>
    Number.isFinite(value) ? Math.round(value) : fallback;
  const width = Math.min(
    DASHBOARD_COLUMNS,
    Math.max(1, integer(geometry.width, 1)),
  );
  return {
    x: Math.min(DASHBOARD_COLUMNS - width, Math.max(0, integer(geometry.x, 0))),
    y: Math.min(10000, Math.max(0, integer(geometry.y, 0))),
    width,
    height: Math.min(4000, Math.max(80, integer(geometry.height, 80))),
  };
}

export function geometryFromPixels(
  x: number,
  y: number,
  width: number,
  height: number,
  canvasWidth = DASHBOARD_CANVAS_WIDTH,
) {
  const columnWidth = dashboardColumnWidth(canvasWidth);
  return clampGeometry({
    x: Math.round(x / columnWidth),
    y: Math.round(y / DASHBOARD_ROW_SNAP) * DASHBOARD_ROW_SNAP,
    width: Math.round(width / columnWidth),
    height: Math.round(height / DASHBOARD_ROW_SNAP) * DASHBOARD_ROW_SNAP,
  });
}

export function canvasHeight(components: Component[], minimumHeight = 720) {
  return Math.max(
    minimumHeight,
    ...components.map((component) => component.y + component.height + 40),
  );
}
