export function templateContext(
  reportName: string,
  parameters: Record<string, unknown>,
  executedAt: Date,
  timezone: string,
) {
  return {
    "report.name": reportName,
    "execution.date": new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: timezone,
    }).format(executedAt),
    ...Object.fromEntries(
      Object.entries(parameters).map(([name, value]) => [
        `parameters.${name}`,
        Array.isArray(value) ? value.join(", ") : String(value ?? ""),
      ]),
    ),
  };
}

export function renderTemplate(
  template: string,
  context: Record<string, string>,
  header: boolean,
) {
  const rendered = String(template ?? "").replace(
    /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g,
    (_match, key: string) => context[key] ?? "",
  );
  return header ? rendered.replace(/[\r\n]+/g, " ").trim() : rendered;
}
