import type { ReportBandDefinition, ReportComponentDefinition } from "./index";

export const REPORT_POSITION_TOP = "Fix Relative to Top";
export const REPORT_POSITION_BOTTOM = "Fix Relative to Bottom";
export const REPORT_STRETCH_NONE = "No Stretch";
export const REPORT_STRETCH_BAND_HEIGHT = "Relative to Band Height";

function stringProp(component: ReportComponentDefinition, key: string): string {
  const value = component.props[key];
  return typeof value === "string" ? value : "";
}

/**
 * Applies the supported Jasper-like positioning rules when a Band height changes.
 * Components are still persisted with absolute coordinates so Preview and PDF use
 * exactly the same geometry shown by the Designer.
 */
export function resizeReportBand(
  band: ReportBandDefinition,
  requestedHeight: number,
  minimumHeight = 8
): ReportBandDefinition {
  const height = Math.max(minimumHeight, Number.isFinite(requestedHeight) ? requestedHeight : band.height);
  const delta = height - band.height;

  if (delta === 0) {
    return band;
  }

  return {
    ...band,
    height,
    components: band.components.map((component) => {
      const stretchType = stringProp(component, "stretchType");
      const positionType = stringProp(component, "positionType");

      if (stretchType === REPORT_STRETCH_BAND_HEIGHT) {
        return {
          ...component,
          height: Math.max(1, component.height + delta)
        };
      }

      if (positionType === REPORT_POSITION_BOTTOM) {
        return {
          ...component,
          y: Math.max(0, component.y + delta)
        };
      }

      return component;
    })
  };
}
