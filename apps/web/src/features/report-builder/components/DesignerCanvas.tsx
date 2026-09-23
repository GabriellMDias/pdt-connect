import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import DOMPurify from "dompurify";
import { Rnd } from "react-rnd";
import {
  useRef,
  useState,
  useEffect,
  type DragEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import type { DesignerDocument, ReportBand, ReportComponent } from "../types";
import {
  bandLabels,
  componentLabels,
  componentText,
  boundedComponent,
  createComponent,
  moveComponents,
  orderedBands,
  snap,
} from "../designer-utils";

export type ComponentSelection = { bandId: string; componentId: string };
export default function DesignerCanvas({
  document,
  zoom,
  selections,
  onSelections,
  onChange,
  onBandSelect,
  onContext,
}: {
  document: DesignerDocument;
  zoom: number;
  selections: ComponentSelection[];
  onSelections: (items: ComponentSelection[]) => void;
  onChange: (document: DesignerDocument) => void;
  onBandSelect: (bandId: string) => void;
  onContext: (
    event: MouseEvent,
    kind: "component" | "band",
    bandId: string,
    componentId?: string,
  ) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const pan = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const resizeCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => resizeCleanup.current?.(), []);
  const [guide, setGuide] = useState<{
    bandId: string;
    x?: number;
    y?: number;
  } | null>(null);
  const config = document.pageConfig;
  const contentWidth = config.widthPx - config.marginLeft - config.marginRight;
  const updateBand = (
    bandId: string,
    updater: (band: ReportBand) => ReportBand,
  ) =>
    onChange({
      ...document,
      layout: {
        ...document.layout,
        bands: document.layout.bands.map((b) =>
          b.id === bandId ? updater(b) : b,
        ),
      },
    });
  const drop = (event: DragEvent, band: ReportBand) => {
    event.preventDefault();
    const type = event.dataTransfer.getData(
      "application/x-report-component",
    ) as ReportComponent["type"];
    if (!Object.hasOwn(componentLabels, type)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const component = boundedComponent(
      createComponent(
        type,
        snap((event.clientX - rect.left) / zoom, config),
        snap((event.clientY - rect.top) / zoom, config),
      ),
      band,
      config,
    );
    updateBand(band.id, (b) => ({
      ...b,
      components: [...b.components, component],
    }));
    onSelections([{ bandId: band.id, componentId: component.id }]);
  };
  const render = (component: ReportComponent) => {
    const props = component.props;
    const value =
      componentText(component) ||
      String(
        component.type === "fieldText"
          ? "$F{field}"
          : component.type === "parameterText"
            ? "$P{parameter}"
            : component.type === "variableText"
              ? "$V{variable}"
              : "",
      );
    if (component.type === "richText")
      return (
        <div
          className="h-full w-full"
          dangerouslySetInnerHTML={{
            __html: DOMPurify.sanitize(value, {
              FORBID_TAGS: ["script", "iframe", "object", "embed"],
              FORBID_ATTR: ["onerror", "onload", "onclick"],
            }),
          }}
        />
      );
    if (component.type === "image") {
      const src = String(props.src ?? "");
      return /^(data:image\/(png|jpeg|gif|webp);base64,|https:\/\/)/i.test(
        src,
      ) ? (
        <img
          src={src}
          alt={String(props.alt ?? "")}
          className="h-full w-full"
          style={{
            objectFit: (props.objectFit ??
              "contain") as React.CSSProperties["objectFit"],
          }}
        />
      ) : (
        <span className="text-xs text-neutral-400">Image</span>
      );
    }
    if (component.type === "line")
      return (
        <div
          className="absolute left-0 right-0 top-1/2 border-t"
          style={{
            borderColor: String(component.style.borderColor ?? "#17201c"),
            borderTopWidth: Number(component.style.borderWidth ?? 1),
            borderStyle: String(component.style.borderStyle ?? "solid"),
          }}
        />
      );
    if (component.type === "rectangle") return null;
    if (component.type === "table") {
      const columns = Array.isArray(props.columns)
        ? (props.columns as Array<{ field: string; label?: string }>)
        : document.fields.slice(0, 3).map((field) => ({
            field: field.name,
            label: field.label,
          }));
      return (
        <div
          className="grid h-full overflow-hidden text-[9px]"
          style={{
            gridTemplateColumns: `repeat(${Math.max(columns.length, 1)}, minmax(0, 1fr))`,
          }}
        >
          {columns.length ? (
            columns.map((column) => (
              <span
                key={column.field}
                className="truncate border p-1"
                title={column.field}
              >
                {column.label || column.field}
              </span>
            ))
          ) : (
            <span className="border p-1 text-neutral-400">
              Configure as colunas
            </span>
          )}
        </div>
      );
    }
    if (component.type === "barcode" || component.type === "chart")
      return (
        <div className="flex h-full items-center justify-center border border-dashed border-neutral-400 text-[10px] text-neutral-500">
          {componentLabels[component.type]} — não renderizado
        </div>
      );
    return <span>{value || componentLabels[component.type]}</span>;
  };
  const componentStyle = (component: ReportComponent) =>
    ({
      fontFamily: String(component.style.fontFamily ?? "Arial"),
      fontSize: Number(component.style.fontSize ?? 12),
      fontWeight: String(component.style.fontWeight ?? "normal"),
      fontStyle: String(component.style.fontStyle ?? "normal"),
      textDecoration: String(component.style.textDecoration ?? "none"),
      color: String(component.style.color ?? "#17201c"),
      backgroundColor:
        String(component.props.mode ?? "transparent").toLowerCase() === "opaque"
          ? String(component.style.backgroundColor ?? "transparent")
          : "transparent",
      textAlign: (component.style.textAlign ?? "left") as
        | "left"
        | "center"
        | "right"
        | "justify",
      lineHeight: Number(component.style.lineHeight ?? 1.2),
      letterSpacing: Number(component.style.letterSpacing ?? 0),
      padding: Number(component.style.padding ?? 0),
      borderWidth: Number(component.style.borderWidth ?? 0),
      borderStyle: String(component.style.borderStyle ?? "solid"),
      borderColor: String(component.style.borderColor ?? "#647067"),
      overflow: String(component.style.overflow ?? "hidden"),
      display: "flex",
      alignItems:
        String(component.style.verticalAlign ?? "middle") === "top"
          ? "flex-start"
          : String(component.style.verticalAlign ?? "middle") === "bottom"
            ? "flex-end"
            : "center",
      justifyContent:
        String(component.style.textAlign ?? "left") === "center"
          ? "center"
          : String(component.style.textAlign ?? "left") === "right"
            ? "flex-end"
            : "flex-start",
    }) as React.CSSProperties;
  const resizeBand = (event: PointerEvent, band: ReportBand) => {
    event.preventDefault();
    resizeCleanup.current?.();
    const startY = event.clientY,
      start = band.height,
      maxBottom = Math.max(8, ...band.components.map((c) => c.y + c.height));
    let next = start;
    const move = (e: globalThis.PointerEvent) => {
      next = Math.max(8, start + (e.clientY - startY) / zoom);
      if (Math.abs(next - maxBottom) <= 6) next = maxBottom;
      setGuide({ bandId: band.id, y: next });
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      resizeCleanup.current = null;
    };
    const cancel = () => {
      cleanup();
      setGuide(null);
    };
    const up = () => {
      cleanup();
      setGuide(null);
      updateBand(band.id, (b) => ({ ...b, height: Math.round(next) }));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    resizeCleanup.current = cleanup;
  };
  return (
    <div
      ref={viewport}
      className="relative h-full min-w-0 flex-1 overflow-auto bg-neutral-200/70 dark:bg-neutral-950"
      onMouseDownCapture={(event) => {
        if (event.button === 1 || event.altKey) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onPointerDownCapture={(event) => {
        if (event.button === 1 || event.altKey) {
          event.preventDefault();
          event.stopPropagation();
          pan.current = {
            x: event.clientX,
            y: event.clientY,
            left: viewport.current?.scrollLeft ?? 0,
            top: viewport.current?.scrollTop ?? 0,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      }}
      onPointerMove={(event) => {
        if (pan.current && viewport.current) {
          viewport.current.scrollLeft =
            pan.current.left - (event.clientX - pan.current.x);
          viewport.current.scrollTop =
            pan.current.top - (event.clientY - pan.current.y);
        }
      }}
      onPointerUp={() => {
        pan.current = null;
      }}
      onPointerCancel={() => {
        pan.current = null;
      }}
      onLostPointerCapture={() => {
        pan.current = null;
      }}
    >
      <div
        className="relative mx-auto my-6"
        style={{
          width: (config.widthPx + 136) * zoom + 24,
          height:
            Math.max(
              config.heightPx,
              config.marginTop +
                config.marginBottom +
                orderedBands(document)
                  .filter((band) => band.enabled)
                  .reduce((height, band) => height + band.height, 0),
            ) *
              zoom +
            24,
        }}
      >
        <div
          className="absolute top-0 bg-white text-neutral-900 shadow-xl"
          style={{
            left: 136 * zoom,
            width: config.widthPx,
            height: config.heightPx,
            transform: `scale(${zoom})`,
            transformOrigin: "top left",
            padding: `${config.marginTop}px ${config.marginRight}px ${config.marginBottom}px ${config.marginLeft}px`,
          }}
        >
          <div style={{ width: contentWidth }}>
            {orderedBands(document)
              .filter((b) => b.enabled)
              .map((band) => {
                const overflow = band.components.some(
                  (c) =>
                    c.x < 0 ||
                    c.y < 0 ||
                    c.x + c.width > contentWidth ||
                    c.y + c.height > band.height,
                );
                return (
                  <div key={band.id} className="relative">
                    <button
                      type="button"
                      title={bandLabels[band.type] ?? band.type}
                      onClick={() => onBandSelect(band.id)}
                      onContextMenu={(event) =>
                        onContext(event, "band", band.id)
                      }
                      className={`absolute right-full top-0 mr-2 flex w-28 items-center justify-end gap-1 truncate text-right text-[10px] font-semibold uppercase tracking-wide ${overflow ? "text-amber-600" : "text-neutral-500"}`}
                    >
                      {overflow && <WarningAmberIcon sx={{ fontSize: 13 }} />}
                      {bandLabels[band.type] ?? band.type}
                    </button>
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => drop(e, band)}
                      onClick={(e) => {
                        if (e.target === e.currentTarget) {
                          onSelections([]);
                          onBandSelect(band.id);
                        }
                      }}
                      onContextMenu={(e) => {
                        if (e.target === e.currentTarget)
                          onContext(e, "band", band.id);
                      }}
                      className={`relative outline outline-1 -outline-offset-1 outline-neutral-300 ${overflow ? "ring-2 ring-inset ring-amber-400" : ""}`}
                      style={{
                        height: band.height,
                        backgroundColor: band.backgroundColor ?? "transparent",
                        backgroundImage: config.showGrid
                          ? "linear-gradient(to right,rgba(16,120,80,.09) 1px,transparent 1px),linear-gradient(to bottom,rgba(16,120,80,.09) 1px,transparent 1px)"
                          : "none",
                        backgroundSize: `${config.gridSize}px ${config.gridSize}px`,
                      }}
                    >
                      {band.components.map((component) => {
                        const selected = selections.some(
                          (s) =>
                            s.componentId === component.id &&
                            s.bandId === band.id,
                        );
                        return (
                          <Rnd
                            key={component.id}
                            scale={zoom}
                            bounds="parent"
                            disableDragging={component.locked}
                            enableResizing={selected && !component.locked}
                            minWidth={1}
                            minHeight={1}
                            position={{ x: component.x, y: component.y }}
                            size={{
                              width: component.width,
                              height: component.height,
                            }}
                            onDrag={(_event, d) =>
                              config.showGuides &&
                              setGuide({ bandId: band.id, x: d.x, y: d.y })
                            }
                            onDragStop={(_event, d) => {
                              setGuide(null);
                              const nextX = snap(d.x, config);
                              const nextY = snap(d.y, config);
                              const deltaX = nextX - component.x;
                              const deltaY = nextY - component.y;
                              onChange(
                                moveComponents(
                                  document,
                                  selected
                                    ? selections.filter(
                                        (item) => item.bandId === band.id,
                                      )
                                    : [
                                        {
                                          bandId: band.id,
                                          componentId: component.id,
                                        },
                                      ],
                                  deltaX,
                                  deltaY,
                                ),
                              );
                            }}
                            onResizeStop={(
                              _event,
                              _direction,
                              ref,
                              _delta,
                              pos,
                            ) =>
                              updateBand(band.id, (b) => ({
                                ...b,
                                components: b.components.map((c) =>
                                  c.id === component.id
                                    ? boundedComponent(
                                        {
                                          ...c,
                                          width: Math.max(
                                            1,
                                            snap(ref.offsetWidth, config),
                                          ),
                                          height: Math.max(
                                            1,
                                            snap(ref.offsetHeight, config),
                                          ),
                                          x: snap(pos.x, config),
                                          y: snap(pos.y, config),
                                        },
                                        b,
                                        config,
                                      )
                                    : c,
                                ),
                              }))
                            }
                            onMouseDown={(event) => {
                              event.stopPropagation();
                              if (event.button !== 0 || event.altKey) return;
                              const item = {
                                bandId: band.id,
                                componentId: component.id,
                              };
                              const group =
                                document.layout.componentGroups.find(
                                  (candidate) =>
                                    candidate.bandId === band.id &&
                                    candidate.componentIds.includes(
                                      component.id,
                                    ),
                                );
                              onSelections(
                                event.ctrlKey || event.metaKey
                                  ? selected
                                    ? selections.filter(
                                        (s) =>
                                          s.bandId !== band.id ||
                                          s.componentId !== component.id,
                                      )
                                    : [...selections, item]
                                  : selected
                                    ? selections
                                    : group
                                      ? group.componentIds.map(
                                          (componentId) => ({
                                            bandId: band.id,
                                            componentId,
                                          }),
                                        )
                                      : [item],
                              );
                            }}
                            onContextMenu={(event: MouseEvent<HTMLElement>) => {
                              event.preventDefault();
                              event.stopPropagation();
                              if (!selected)
                                onSelections([
                                  {
                                    bandId: band.id,
                                    componentId: component.id,
                                  },
                                ]);
                              onContext(
                                event,
                                "component",
                                band.id,
                                component.id,
                              );
                            }}
                            className={`${selected ? "ring-2 ring-pilar-green" : "hover:ring-1 hover:ring-emerald-400"} ${component.visible ? "" : "opacity-35"} ${component.locked ? "cursor-not-allowed" : ""}`}
                            style={{
                              zIndex: component.zIndex,
                              ...componentStyle(component),
                            }}
                          >
                            {render(component)}
                          </Rnd>
                        );
                      })}
                      {guide?.bandId === band.id && guide.x !== undefined && (
                        <div
                          className="pointer-events-none absolute inset-y-0 border-l border-fuchsia-500"
                          style={{ left: guide.x }}
                        />
                      )}
                      {guide?.bandId === band.id && guide.y !== undefined && (
                        <div
                          className="pointer-events-none absolute inset-x-0 border-t border-fuchsia-500"
                          style={{ top: guide.y }}
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Redimensionar ${bandLabels[band.type] ?? band.type}`}
                      onPointerDown={(event) => resizeBand(event, band)}
                      className="absolute inset-x-0 bottom-0 z-40 h-1 cursor-row-resize bg-transparent hover:bg-pilar-green/60"
                    />
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
}
