import TuneIcon from "@mui/icons-material/Tune";
import { useEffect, useState } from "react";
import type {
  DesignerDocument,
  PageSize,
  ReportComponent,
  Selection,
} from "../types";
import {
  componentAt,
  componentLabels,
  componentText,
  setPagePreset,
  updateBand,
  updateComponent,
  validateExpression,
} from "../designer-utils";

const control =
  "w-full rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-950";
const Section = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <section className="border-b border-neutral-200 p-3 dark:border-neutral-700">
    <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-neutral-500">
      {title}
    </h3>
    <div className="space-y-2">{children}</div>
  </section>
);
const Field = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <label className="block text-xs text-neutral-600 dark:text-neutral-300">
    <span className="mb-1 block">{label}</span>
    {children}
  </label>
);
export default function PropertiesPanel({
  collapsed,
  document,
  selection,
  onChange,
  onEditMetadata,
}: {
  collapsed: boolean;
  document: DesignerDocument;
  selection: Selection;
  onChange: (document: DesignerDocument) => void;
  onEditMetadata: () => void;
}) {
  if (collapsed)
    return (
      <div
        className="flex h-full w-9 items-start justify-center border-l border-neutral-200 bg-white py-3 dark:border-neutral-700 dark:bg-neutral-900"
        title="Properties"
      >
        <TuneIcon />
      </div>
    );
  const band =
    selection.kind === "band"
      ? document.layout.bands.find((b) => b.id === selection.bandId)
      : undefined;
  const component = componentAt(document, selection);
  const setPage = (patch: Partial<typeof document.pageConfig>) =>
    onChange({
      ...document,
      pageConfig: { ...document.pageConfig, ...patch },
      layout: {
        ...document.layout,
        pageConfig: { ...document.pageConfig, ...patch },
      },
    });
  const setComponent = (patch: Partial<ReportComponent>) => {
    if (selection.kind === "component")
      onChange(
        updateComponent(
          document,
          selection.bandId,
          selection.componentId,
          patch,
        ),
      );
  };
  const setStyle = (key: string, value: unknown) =>
    component && setComponent({ style: { ...component.style, [key]: value } });
  const toggleTextDecoration = (
    decoration: "underline" | "line-through",
    enabled: boolean,
  ) => {
    if (!component) return;
    const values = new Set(
      String(component.style.textDecoration ?? "")
        .split(/\s+/)
        .filter((value) => value && value !== "none"),
    );
    if (enabled) values.add(decoration);
    else values.delete(decoration);
    setStyle("textDecoration", values.size ? [...values].join(" ") : "none");
  };
  const setProps = (key: string, value: unknown) =>
    component && setComponent({ props: { ...component.props, [key]: value } });
  const expressionError = component
    ? validateExpression(component.printWhenExpression)
    : band
      ? validateExpression(band.printWhenExpression)
      : null;
  return (
    <aside className="h-full w-[248px] shrink-0 overflow-y-auto border-l border-neutral-200 bg-white xl:w-[280px] dark:border-neutral-700 dark:bg-neutral-900">
      <div className="sticky top-0 z-10 border-b border-neutral-200 bg-white px-4 py-3 font-semibold dark:border-neutral-700 dark:bg-neutral-900">
        Properties
      </div>
      {selection.kind === "page" && (
        <>
          <Section title="Page">
            <Field label="Size">
              <select
                className={control}
                value={document.pageConfig.size}
                onChange={(e) =>
                  setPage(
                    setPagePreset(
                      document.pageConfig,
                      e.target.value as PageSize,
                      document.pageConfig.orientation,
                    ),
                  )
                }
              >
                {["A3", "A4", "A5", "LETTER", "LEGAL", "CUSTOM"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field label="Orientation">
              <select
                className={control}
                value={document.pageConfig.orientation}
                onChange={(e) =>
                  setPage(
                    setPagePreset(
                      document.pageConfig,
                      document.pageConfig.size,
                      e.target.value as "portrait" | "landscape",
                    ),
                  )
                }
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </Field>
            {document.pageConfig.size === "CUSTOM" && (
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Width"
                  min={Math.max(
                    100,
                    document.pageConfig.marginLeft +
                      document.pageConfig.marginRight +
                      1,
                  )}
                  value={document.pageConfig.widthPx}
                  onChange={(value) => setPage({ widthPx: value })}
                />
                <NumberField
                  label="Height"
                  min={Math.max(
                    100,
                    document.pageConfig.marginTop +
                      document.pageConfig.marginBottom +
                      1,
                  )}
                  value={document.pageConfig.heightPx}
                  onChange={(value) => setPage({ heightPx: value })}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  "marginTop",
                  "marginRight",
                  "marginBottom",
                  "marginLeft",
                ] as const
              ).map((key) => (
                <NumberField
                  key={key}
                  label={key.replace("margin", "")}
                  value={document.pageConfig[key]}
                  min={0}
                  max={
                    key === "marginLeft"
                      ? document.pageConfig.widthPx -
                        document.pageConfig.marginRight -
                        1
                      : key === "marginRight"
                        ? document.pageConfig.widthPx -
                          document.pageConfig.marginLeft -
                          1
                        : key === "marginTop"
                          ? document.pageConfig.heightPx -
                            document.pageConfig.marginBottom -
                            1
                          : document.pageConfig.heightPx -
                            document.pageConfig.marginTop -
                            1
                  }
                  onChange={(value) => setPage({ [key]: value })}
                />
              ))}
            </div>
          </Section>
          <Section title="Grade e guias">
            <NumberField
              label="Espaçamento da grade"
              min={1}
              value={document.pageConfig.gridSize}
              onChange={(value) => setPage({ gridSize: Math.max(1, value) })}
            />
            {(["showGrid", "snapToGrid", "showGuides"] as const).map((key) => (
              <Check
                key={key}
                label={
                  {
                    showGrid: "Mostrar grade",
                    snapToGrid: "Ajustar à grade",
                    showGuides: "Mostrar guias",
                  }[key]
                }
                checked={document.pageConfig[key]}
                onChange={(value) => setPage({ [key]: value })}
              />
            ))}
          </Section>
        </>
      )}
      {band && (
        <>
          <Section title="Band Properties">
            <NumberField
              label="Height"
              min={8}
              value={band.height}
              onChange={(height) =>
                onChange(
                  updateBand(document, band.id, {
                    height: Math.max(8, height),
                  }),
                )
              }
            />
            <Field label="Background">
              <input
                type="color"
                className={control}
                value={band.backgroundColor ?? "#ffffff"}
                onChange={(e) =>
                  onChange(
                    updateBand(document, band.id, {
                      backgroundColor: e.target.value,
                    }),
                  )
                }
              />
            </Field>
            <Check
              label="Visible"
              checked={band.enabled}
              disabled={band.id === "detail"}
              onChange={(enabled) =>
                onChange(updateBand(document, band.id, { enabled }))
              }
            />
          </Section>
          <Section title="Print / Visibility">
            <Field label="Print When Expression">
              <input
                className={control}
                value={band.printWhenExpression ?? ""}
                onChange={(e) =>
                  onChange(
                    updateBand(document, band.id, {
                      printWhenExpression: e.target.value || null,
                    }),
                  )
                }
              />
            </Field>
            {expressionError && (
              <p className="text-xs text-red-600">{expressionError}</p>
            )}
          </Section>
        </>
      )}
      {component && (
        <>
          <Section title="Properties">
            <div className="rounded-lg bg-neutral-100 p-2 text-sm dark:bg-neutral-800">
              {componentLabels[component.type]}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["x", "y", "width", "height", "zIndex"] as const).map((key) => (
                <NumberField
                  key={key}
                  label={key}
                  value={component[key]}
                  min={
                    key === "width" || key === "height"
                      ? 1
                      : key === "zIndex"
                        ? undefined
                        : 0
                  }
                  onChange={(value) => setComponent({ [key]: value })}
                />
              ))}
            </div>
            <Check
              label="Locked"
              checked={component.locked}
              onChange={(locked) => setComponent({ locked })}
            />
            <Check
              label="Visible"
              checked={component.visible}
              onChange={(visible) => setComponent({ visible })}
            />
          </Section>
          {!["line", "rectangle", "image", "barcode", "chart"].includes(
            component.type,
          ) && (
            <>
              <Section title="Text Field Properties">
                <Field label="Content / Expression">
                  <textarea
                    className={control}
                    rows={3}
                    value={componentText(component)}
                    onChange={(e) =>
                      setProps(
                        component.type === "staticText" ||
                          component.type === "richText"
                          ? "content"
                          : "expression",
                        e.target.value,
                      )
                    }
                  />
                </Field>
                <Check
                  label="Blank when null"
                  checked={Boolean(component.props.blankWhenNull)}
                  onChange={(value) => setProps("blankWhenNull", value)}
                />
                <Check
                  label="Remove line when blank"
                  checked={Boolean(component.props.removeLineWhenBlank)}
                  onChange={(value) => setProps("removeLineWhenBlank", value)}
                />
                <Field label="Format / pattern">
                  <input
                    className={control}
                    value={String(component.props.format ?? "")}
                    onChange={(event) =>
                      setProps("format", event.target.value || undefined)
                    }
                  />
                </Field>
              </Section>
              <Section title="Text Properties">
                <Field label="Mode">
                  <select
                    className={control}
                    value={String(component.props.mode ?? "transparent")}
                    onChange={(event) => setProps("mode", event.target.value)}
                  >
                    <option value="transparent">Transparent</option>
                    <option value="opaque">Opaque</option>
                  </select>
                </Field>
                <Field label="Font Family">
                  <select
                    className={control}
                    value={String(component.style.fontFamily ?? "Arial")}
                    onChange={(e) => setStyle("fontFamily", e.target.value)}
                  >
                    {[
                      "Arial",
                      "Verdana",
                      "Tahoma",
                      "Times New Roman",
                      "Courier New",
                      "Georgia",
                    ].map((font) => (
                      <option key={font}>{font}</option>
                    ))}
                  </select>
                </Field>
                <NumberField
                  label="Font Size"
                  min={1}
                  value={Number(component.style.fontSize ?? 12)}
                  onChange={(value) => setStyle("fontSize", value)}
                />
                <NumberField
                  label="Line height"
                  min={0.1}
                  value={Number(component.style.lineHeight ?? 1.2)}
                  onChange={(value) => setStyle("lineHeight", value)}
                />
                <NumberField
                  label="Letter spacing"
                  value={Number(component.style.letterSpacing ?? 0)}
                  onChange={(value) => setStyle("letterSpacing", value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Check
                    label="Bold"
                    checked={component.style.fontWeight === "bold"}
                    onChange={(value) =>
                      setStyle("fontWeight", value ? "bold" : "normal")
                    }
                  />
                  <Check
                    label="Italic"
                    checked={component.style.fontStyle === "italic"}
                    onChange={(value) =>
                      setStyle("fontStyle", value ? "italic" : "normal")
                    }
                  />
                  <Check
                    label="Underline"
                    checked={String(
                      component.style.textDecoration ?? "",
                    ).includes("underline")}
                    onChange={(value) =>
                      toggleTextDecoration("underline", value)
                    }
                  />
                  <Check
                    label="Strike"
                    checked={String(
                      component.style.textDecoration ?? "",
                    ).includes("line-through")}
                    onChange={(value) =>
                      toggleTextDecoration("line-through", value)
                    }
                  />
                </div>
                <Field label="Text align">
                  <select
                    className={control}
                    value={String(component.style.textAlign ?? "left")}
                    onChange={(e) => setStyle("textAlign", e.target.value)}
                  >
                    <option>left</option>
                    <option>center</option>
                    <option>right</option>
                    <option>justify</option>
                  </select>
                </Field>
                <Field label="Vertical align">
                  <select
                    className={control}
                    value={String(component.style.verticalAlign ?? "middle")}
                    onChange={(e) => setStyle("verticalAlign", e.target.value)}
                  >
                    <option>top</option>
                    <option>middle</option>
                    <option>bottom</option>
                  </select>
                </Field>
                <Field label="Color">
                  <input
                    type="color"
                    className={control}
                    value={String(component.style.color ?? "#17201c")}
                    onChange={(e) => setStyle("color", e.target.value)}
                  />
                </Field>
                <Field label="Background">
                  <input
                    type="color"
                    className={control}
                    value={
                      /^#[0-9a-f]{6}$/i.test(
                        String(component.style.backgroundColor),
                      )
                        ? String(component.style.backgroundColor)
                        : "#ffffff"
                    }
                    onChange={(e) =>
                      setStyle("backgroundColor", e.target.value)
                    }
                  />
                </Field>
                <NumberField
                  label="Padding"
                  min={0}
                  value={Number(component.style.padding ?? 0)}
                  onChange={(value) => setStyle("padding", value)}
                />
              </Section>
            </>
          )}
          {component.type === "image" && (
            <Section title="Image Properties">
              <Field label="Source (HTTPS or data:image)">
                <textarea
                  className={control}
                  rows={3}
                  value={String(component.props.src ?? "")}
                  onChange={(event) => setProps("src", event.target.value)}
                />
              </Field>
              <Field label="Alternative text">
                <input
                  className={control}
                  value={String(component.props.alt ?? "")}
                  onChange={(event) => setProps("alt", event.target.value)}
                />
              </Field>
              <Field label="Fit">
                <select
                  className={control}
                  value={String(component.props.objectFit ?? "contain")}
                  onChange={(event) =>
                    setProps("objectFit", event.target.value)
                  }
                >
                  <option>contain</option>
                  <option>cover</option>
                  <option>fill</option>
                  <option>none</option>
                </select>
              </Field>
            </Section>
          )}
          {component.type === "table" && (
            <Section title="Table Properties">
              <Field label="Fields (comma-separated)">
                <textarea
                  className={control}
                  rows={3}
                  key={`${component.id}:${JSON.stringify(component.props.columns)}`}
                  defaultValue={(Array.isArray(component.props.columns)
                    ? (component.props.columns as Array<{ field: string }>)
                    : []
                  )
                    .map((column) => column.field)
                    .join(", ")}
                  onBlur={(event) =>
                    setProps(
                      "columns",
                      event.target.value
                        .split(",")
                        .map((field) => field.trim())
                        .filter(Boolean)
                        .map((field) => ({
                          field,
                          label:
                            document.fields.find(
                              (candidate) => candidate.name === field,
                            )?.label ?? field,
                        })),
                    )
                  }
                />
              </Field>
              <p className="text-xs text-neutral-500">
                Use somente Fields detectados pela Report Query.
              </p>
            </Section>
          )}
          {(component.type === "barcode" || component.type === "chart") && (
            <Section title="Placeholder">
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Este componente permanece somente como placeholder visual e não
                expõe configuração de renderização.
              </p>
            </Section>
          )}
          <Section title="Border Properties">
            <NumberField
              label="Width"
              min={0}
              value={Number(component.style.borderWidth ?? 0)}
              onChange={(value) => setStyle("borderWidth", value)}
            />
            <Field label="Style">
              <select
                className={control}
                value={String(component.style.borderStyle ?? "solid")}
                onChange={(e) => setStyle("borderStyle", e.target.value)}
              >
                <option>solid</option>
                <option>dashed</option>
                <option>dotted</option>
                <option>double</option>
              </select>
            </Field>
            <Field label="Color">
              <input
                type="color"
                className={control}
                value={String(component.style.borderColor ?? "#647067")}
                onChange={(e) => setStyle("borderColor", e.target.value)}
              />
            </Field>
          </Section>
          <Section title="Print / Visibility Properties">
            <Field label="Print When Expression">
              <input
                className={control}
                value={component.printWhenExpression ?? ""}
                onChange={(e) =>
                  setComponent({ printWhenExpression: e.target.value || null })
                }
              />
            </Field>
            {expressionError && (
              <p className="text-xs text-red-600">{expressionError}</p>
            )}
            <Field label="Overflow">
              <select
                className={control}
                value={String(component.style.overflow ?? "hidden")}
                onChange={(e) => setStyle("overflow", e.target.value)}
              >
                <option>hidden</option>
                <option>visible</option>
                <option>auto</option>
              </select>
            </Field>
          </Section>
        </>
      )}
      {["parameter", "field", "variable", "group"].includes(selection.kind) && (
        <Section title="Metadata">
          <button
            className="w-full rounded-lg bg-pilar-green px-3 py-2 text-sm text-white"
            onClick={onEditMetadata}
          >
            Editar
          </button>
        </Section>
      )}
      {selection.kind === "componentGroup" && (
        <Section title="Grupo de componentes">
          <p className="text-sm">
            {
              document.layout.componentGroups.find(
                (group) => group.id === selection.groupId,
              )?.name
            }
          </p>
          <p className="text-xs text-neutral-500">
            Use o menu do grupo para agrupar, bloquear ou alterar a
            visibilidade.
          </p>
        </Section>
      )}
      {!component &&
        !band &&
        ![
          "page",
          "parameter",
          "field",
          "variable",
          "group",
          "componentGroup",
        ].includes(selection.kind) && (
          <div className="p-6 text-center text-sm text-neutral-500">
            Selecione Page, uma Band ou um componente.
          </div>
        )}
    </aside>
  );
}
function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  const [input, setInput] = useState(String(value));
  useEffect(() => setInput(String(value)), [value]);
  return (
    <Field label={label}>
      <input
        type="number"
        className={control}
        min={min}
        max={max}
        step="any"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onBlur={() => {
          const parsed = input.trim() ? Number(input) : value;
          const next = Number.isFinite(parsed)
            ? Math.max(min ?? -Infinity, Math.min(max ?? Infinity, parsed))
            : value;
          setInput(String(next));
          if (next !== value) onChange(next);
        }}
      />
    </Field>
  );
}
function Check({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}
