import type { ReportParameter } from "../report-builder/types";

export function defaultDashboardParameterValue(parameter: ReportParameter) {
  if (parameter.defaultValue !== undefined && parameter.defaultValue !== null)
    return parameter.defaultValue;
  if (parameter.type === "multiSelect") return [];
  if (parameter.type === "boolean") return false;
  if (parameter.type === "dateRange") return { start: "", end: "" };
  return "";
}

export function componentParameterValues(
  values: Record<string, unknown>,
  parameterNames: string[] | undefined,
) {
  return Object.fromEntries(
    (parameterNames ?? []).flatMap((name) =>
      Object.prototype.hasOwnProperty.call(values, name)
        ? [[name, values[name]]]
        : [],
    ),
  );
}

export function parameterValuesKey(values: Record<string, unknown>) {
  return JSON.stringify(
    Object.keys(values)
      .sort()
      .map((name) => [name, values[name]]),
  );
}
