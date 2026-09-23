import AddIcon from "@mui/icons-material/Add";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import DataObjectIcon from "@mui/icons-material/DataObject";
import DescriptionIcon from "@mui/icons-material/Description";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FunctionsIcon from "@mui/icons-material/Functions";
import LayersIcon from "@mui/icons-material/Layers";
import ViewAgendaIcon from "@mui/icons-material/ViewAgenda";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import WidgetsIcon from "@mui/icons-material/Widgets";
import {
  useEffect,
  useMemo,
  useState,
  Fragment,
  type MouseEvent,
  type ReactNode,
} from "react";
import { bandLabels, componentLabels } from "../designer-utils";
import type {
  ComponentType,
  DesignerDocument,
  ReportBand,
  Selection,
} from "../types";

const palette = Object.keys(componentLabels) as ComponentType[];
const standardBandIds = [
  "title",
  "pageHeader",
  "columnHeader",
  "detail",
  "columnFooter",
  "pageFooter",
  "summary",
];
type InspectorAction = (
  kind:
    | "parameter"
    | "field"
    | "variable"
    | "group"
    | "band"
    | "component"
    | "componentGroup",
  action: string,
  id?: string,
) => void;
export default function PaletteInspector(props: {
  collapsed: boolean;
  tab: "palette" | "inspector";
  onTab: (tab: "palette" | "inspector") => void;
  document: DesignerDocument;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onAction: InspectorAction;
  onContext: (event: MouseEvent, selection: Selection) => void;
}) {
  const {
    collapsed,
    tab,
    onTab,
    document,
    selection,
    onSelect,
    onAction,
    onContext,
  } = props;
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (selection.kind === "component")
      setExpanded(
        (current) =>
          new Set([...current, "report", "bands", `band:${selection.bandId}`]),
      );
    if (selection.kind === "group")
      setExpanded(
        (current) =>
          new Set([
            ...current,
            "report",
            "groups",
            `group:${selection.groupId}`,
          ]),
      );
  }, [selection]);
  const groupsByBand = useMemo(
    () =>
      new Map(
        document.layout.bands.map((band) => [
          band.id,
          document.layout.componentGroups.filter(
            (group) => group.bandId === band.id,
          ),
        ]),
      ),
    [document.layout],
  );
  if (collapsed)
    return (
      <div className="flex h-full w-9 flex-col items-center gap-2 border-r border-neutral-200 bg-white py-3 dark:border-neutral-700 dark:bg-neutral-900">
        <button title="Palette" onClick={() => onTab("palette")}>
          <WidgetsIcon />
        </button>
        <button title="Report Inspector" onClick={() => onTab("inspector")}>
          <DescriptionIcon />
        </button>
      </div>
    );
  const toggle = (key: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const section = (
    key: string,
    label: string,
    icon: ReactNode,
    children: ReactNode,
    add?: () => void,
    item?: Selection,
  ) => (
    <div key={key}>
      <div className="group flex items-center gap-1 rounded-lg px-1 py-1 hover:bg-neutral-100 dark:hover:bg-neutral-800">
        <button
          className={
            item
              ? "shrink-0"
              : "flex min-w-0 flex-1 items-center gap-1 text-left"
          }
          aria-label={`${expanded.has(key) ? "Recolher" : "Expandir"} ${label}`}
          aria-expanded={expanded.has(key)}
          onClick={() => toggle(key)}
        >
          {expanded.has(key) ? (
            <ExpandMoreIcon fontSize="small" />
          ) : (
            <ChevronRightIcon fontSize="small" />
          )}
          {!item && (
            <>
              {icon}
              <span className="truncate" title={label}>
                {label}
              </span>
            </>
          )}
        </button>
        {item && (
          <button
            className={`flex min-w-0 flex-1 items-center gap-1 rounded px-1 text-left ${JSON.stringify(selection) === JSON.stringify(item) ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100" : ""}`}
            onClick={() => onSelect(item)}
            onContextMenu={(event) => onContext(event, item)}
          >
            {icon}
            <span className="truncate" title={label}>
              {label}
            </span>
          </button>
        )}
        {add && (
          <button title={`Adicionar ${label}`} onClick={add}>
            <AddIcon fontSize="small" />
          </button>
        )}
      </div>
      {expanded.has(key) && (
        <div className="ml-4 border-l border-neutral-200 pl-2 dark:border-neutral-700">
          {children}
        </div>
      )}
    </div>
  );
  const leaf = (
    label: string,
    icon: ReactNode,
    selected: boolean,
    onClick: () => void,
    onMenu: (event: MouseEvent) => void,
    warning = false,
  ) => (
    <button
      key={label}
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${selected ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100" : "hover:bg-neutral-100 dark:hover:bg-neutral-800"}`}
      onClick={onClick}
      onContextMenu={onMenu}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate" title={label}>
        {label}
      </span>
      {warning && (
        <WarningAmberIcon className="text-amber-500" fontSize="inherit" />
      )}
    </button>
  );
  const bandNode = (band: ReportBand) =>
    section(
      `band:${band.id}`,
      bandLabels[band.type] ?? band.type,
      <ViewAgendaIcon fontSize="small" />,
      <>
        {band.components.map((component) => (
          <Fragment key={component.id}>
            {leaf(
              componentLabels[component.type],
              <WidgetsIcon fontSize="small" />,
              selection.kind === "component" &&
                selection.componentId === component.id,
              () =>
                onSelect({
                  kind: "component",
                  bandId: band.id,
                  componentId: component.id,
                }),
              (event) =>
                onContext(event, {
                  kind: "component",
                  bandId: band.id,
                  componentId: component.id,
                }),
              component.y + component.height > band.height,
            )}
          </Fragment>
        ))}
        {(groupsByBand.get(band.id) ?? []).map((group) => (
          <Fragment key={group.id}>
            {leaf(
              group.name,
              <LayersIcon fontSize="small" />,
              selection.kind === "componentGroup" &&
                selection.groupId === group.id,
              () => onSelect({ kind: "componentGroup", groupId: group.id }),
              (event) =>
                onContext(event, { kind: "componentGroup", groupId: group.id }),
            )}
          </Fragment>
        ))}
      </>,
      undefined,
      { kind: "band", bandId: band.id },
    );
  const bandNodes = (
    <>
      {document.layout.bands
        .filter((b) => !b.type.startsWith("group"))
        .map(bandNode)}
      {standardBandIds
        .filter((key) => !document.layout.bands.some((b) => b.id === key))
        .map((key) =>
          leaf(
            `Restaurar ${bandLabels[key]}`,
            <AddIcon fontSize="small" />,
            false,
            () => onAction("band", "restore", key),
            () => {},
          ),
        )}
    </>
  );
  const groupNodes = document.groups.map((group) =>
    section(
      `group:${group.id}`,
      group.name,
      <LayersIcon fontSize="small" />,
      <>
        {[group.headerBand.id, group.footerBand.id]
          .map(
            (bandId) =>
              document.layout.bands.find((b) => b.id === bandId) ??
              (bandId === group.headerBand.id
                ? group.headerBand
                : group.footerBand),
          )
          .map(bandNode)}
      </>,
      undefined,
      { kind: "group", groupId: group.id },
    ),
  );
  return (
    <aside className="flex h-full w-[228px] shrink-0 flex-col border-r border-neutral-200 bg-white xl:w-[252px] dark:border-neutral-700 dark:bg-neutral-900">
      <div className="grid grid-cols-2 border-b border-neutral-200 p-2 dark:border-neutral-700">
        <button
          className={`rounded-lg px-2 py-2 text-sm ${tab === "palette" ? "bg-pilar-green text-white" : ""}`}
          onClick={() => onTab("palette")}
        >
          Palette
        </button>
        <button
          className={`rounded-lg px-2 py-2 text-sm ${tab === "inspector" ? "bg-pilar-green text-white" : ""}`}
          onClick={() => onTab("inspector")}
        >
          Report Inspector
        </button>
      </div>
      {tab === "palette" ? (
        <div className="grid grid-cols-2 content-start gap-2 overflow-y-auto p-2">
          {palette.map((type) => (
            <div
              key={type}
              draggable
              onDragStart={(event) =>
                event.dataTransfer.setData(
                  "application/x-report-component",
                  type,
                )
              }
              className="cursor-grab rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-center text-xs font-medium hover:border-pilar-green dark:border-neutral-700 dark:bg-neutral-800"
              title={`Arraste ${componentLabels[type]} para uma Band`}
            >
              <WidgetsIcon fontSize="small" />
              <div className="mt-1">{componentLabels[type]}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-y-auto p-2 text-sm">
          {section(
            "report",
            "Report",
            <DescriptionIcon fontSize="small" />,
            <>
              {leaf(
                "Page",
                <DescriptionIcon fontSize="small" />,
                selection.kind === "page",
                () => onSelect({ kind: "page" }),
                (event) => onContext(event, { kind: "page" }),
              )}
              {section(
                "parameters",
                `Parameters (${document.parameters.length})`,
                <DataObjectIcon fontSize="small" />,
                document.parameters.map((p) =>
                  leaf(
                    p.label || p.name,
                    <DataObjectIcon fontSize="small" />,
                    selection.kind === "parameter" && selection.name === p.name,
                    () => onSelect({ kind: "parameter", name: p.name }),
                    (event) =>
                      onContext(event, { kind: "parameter", name: p.name }),
                  ),
                ),
                () => onAction("parameter", "add"),
              )}
              {section(
                "fields",
                `Fields (${document.fields.length})`,
                <DataObjectIcon fontSize="small" />,
                document.fields.map((f) =>
                  leaf(
                    f.label || f.name,
                    <DataObjectIcon fontSize="small" />,
                    selection.kind === "field" && selection.name === f.name,
                    () => onSelect({ kind: "field", name: f.name }),
                    (event) =>
                      onContext(event, { kind: "field", name: f.name }),
                  ),
                ),
              )}
              {section(
                "variables",
                `Variables (${document.variables.length})`,
                <FunctionsIcon fontSize="small" />,
                document.variables.map((v) =>
                  leaf(
                    v.label || v.name,
                    <FunctionsIcon fontSize="small" />,
                    selection.kind === "variable" && selection.name === v.name,
                    () => onSelect({ kind: "variable", name: v.name }),
                    (event) =>
                      onContext(event, { kind: "variable", name: v.name }),
                  ),
                ),
                () => onAction("variable", "add"),
              )}
              {section(
                "bands",
                "Bands",
                <ViewAgendaIcon fontSize="small" />,
                bandNodes,
              )}
              {section(
                "groups",
                `Groups (${document.groups.length})`,
                <LayersIcon fontSize="small" />,
                groupNodes,
                () => onAction("group", "add"),
              )}
            </>,
          )}
        </div>
      )}
    </aside>
  );
}
