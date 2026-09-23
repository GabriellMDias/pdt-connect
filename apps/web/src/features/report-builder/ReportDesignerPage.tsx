import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CodeIcon from "@mui/icons-material/Code";
import PublishIcon from "@mui/icons-material/Publish";
import PreviewIcon from "@mui/icons-material/Preview";
import RedoIcon from "@mui/icons-material/Redo";
import SaveIcon from "@mui/icons-material/Save";
import UndoIcon from "@mui/icons-material/Undo";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../components/Layout";
import DefaultButton from "../../components/inputs/DefaultButton";
import { useAuth } from "../../hooks/useAuth";
import { hasPermission } from "../../services/permission";
import { reportBuilderApi } from "./api";
import ContextMenu, { type MenuAction } from "./components/ContextMenu";
import DesignerCanvas, {
  type ComponentSelection,
} from "./components/DesignerCanvas";
import MetadataDialog from "./components/MetadataDialog";
import PaletteInspector from "./components/PaletteInspector";
import PropertiesPanel from "./components/PropertiesPanel";
import ReportQueryModal from "./components/ReportQueryModal";
import ReportPreviewPanel from "./components/ReportPreviewPanel";
import ReportDialog from "./components/ReportDialog";
import {
  alignComponents,
  bandLabels,
  boundedComponent,
  componentLabels,
  createComponent,
  designerHistoryReducer,
  initialDesignerHistory,
  moveComponents,
  id,
  updateBand,
  updateComponent,
  type AlignAction,
} from "./designer-utils";
import type {
  ComponentGroup,
  ComponentType,
  DesignerDocument,
  DraftResponse,
  ReportBand,
  ReportField,
  ReportGroup,
  ReportParameter,
  ReportVariable,
  Selection,
} from "./types";

type MetadataKind = "parameter" | "variable" | "group" | "field";
const standardBands: Record<
  string,
  { type: ReportBand["type"]; height: number }
> = {
  title: { type: "title", height: 80 },
  pageHeader: { type: "pageHeader", height: 56 },
  columnHeader: { type: "columnHeader", height: 40 },
  detail: { type: "detail", height: 160 },
  columnFooter: { type: "columnFooter", height: 40 },
  pageFooter: { type: "pageFooter", height: 56 },
  summary: { type: "summary", height: 80 },
};
export default function ReportDesignerPage() {
  const { id: reportId = "" } = useParams();
  const navigate = useNavigate();
  const { token, userId, permissions } = useAuth();
  const canPublish =
    userId === 0 || hasPermission(permissions, "reports:publicar");
  const [draft, setDraft] = useState<DraftResponse | null>(null);
  const [history, dispatch] = useReducer(
    designerHistoryReducer,
    initialDesignerHistory,
  );
  const { document: doc, past, future } = history;
  const dirty = Boolean(doc && JSON.stringify(doc) !== history.saved);
  const latestDoc = useRef(doc);
  const latestDraft = useRef(draft);
  useLayoutEffect(() => {
    latestDoc.current = doc;
    latestDraft.current = draft;
  }, [doc, draft]);
  const [selection, setSelection] = useState<Selection>({ kind: "page" });
  const [componentSelections, setComponentSelections] = useState<
    ComponentSelection[]
  >([]);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [topCollapsed, setTopCollapsed] = useState(false);
  const [leftTab, setLeftTab] = useState<"palette" | "inspector">("palette");
  const [zoom, setZoom] = useState(0.85);
  const [queryOpen, setQueryOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const publishingRef = useRef(false);
  const saveRequest = useRef<Promise<boolean> | null>(null);
  const loadGeneration = useRef(0);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [metadata, setMetadata] = useState<{
    kind: MetadataKind;
    value?: ReportParameter | ReportVariable | ReportGroup | ReportField;
  } | null>(null);
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    title: string;
    actions: MenuAction[];
  } | null>(null);
  const clipboard = useRef<
    Array<{ bandId: string; component: ReturnType<typeof createComponent> }>
  >([]);
  const styleClipboard = useRef<Record<string, unknown> | null>(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    loadGeneration.current += 1;
    dispatch({ type: "reset" });
    setDraft(null);
    setLoadError("");
    setSelection({ kind: "page" });
    setComponentSelections([]);
    setMenu(null);
    setQueryOpen(false);
    setPreviewOpen(false);
    setLeaveOpen(false);
    setMetadata(null);
    clipboard.current = [];
    void reportBuilderApi
      .draft(token, reportId, controller.signal)
      .then((result) => {
        if (!active) return;
        setDraft(result);
        dispatch({
          type: "load",
          document: {
            sqlText: result.version.sqlText,
            pageConfig: result.version.pageConfig,
            layout: {
              ...result.version.layout,
              pageConfig: result.version.pageConfig,
              componentGroups: result.version.layout.componentGroups ?? [],
            },
            parameters: result.version.parameters,
            fields: result.version.fields,
            variables: result.version.variables,
            groups: result.version.groups,
          },
        });
      })
      .catch((e) => {
        if (active)
          setLoadError(
            e instanceof Error ? e.message : "Falha ao abrir Designer.",
          );
      });
    return () => {
      active = false;
      loadGeneration.current += 1;
      controller.abort();
    };
  }, [reportId, token, loadAttempt]);
  const commit = useCallback((next: DesignerDocument) => {
    dispatch({ type: "commit", document: next });
  }, []);
  const undo = useCallback(() => {
    dispatch({ type: "undo" });
    setMenu(null);
  }, []);
  const redo = useCallback(() => {
    dispatch({ type: "redo" });
    setMenu(null);
  }, []);
  const save = useCallback((): Promise<boolean> => {
    if (saveRequest.current) return saveRequest.current;
    const document = latestDoc.current;
    const currentDraft = latestDraft.current;
    if (!document || !currentDraft) return Promise.resolve(false);
    const generation = loadGeneration.current;
    setSaving(true);
    const request = (async () => {
      try {
        const result = await reportBuilderApi.save(token, reportId, {
          versionId: currentDraft.version.id,
          revision: currentDraft.version.revision,
          ...document,
        });
        if (generation !== loadGeneration.current) return false;
        latestDraft.current = result;
        setDraft(result);
        dispatch({ type: "saved", document });
        const current =
          JSON.stringify(latestDoc.current) === JSON.stringify(document);
        if (current) toast.success("Rascunho salvo.");
        else
          toast.info(
            "Rascunho salvo. Há alterações posteriores que ainda precisam ser salvas.",
          );
        return current;
      } catch (e) {
        if (generation === loadGeneration.current)
          toast.error(e instanceof Error ? e.message : "Falha ao salvar.");
        return false;
      } finally {
        saveRequest.current = null;
        setSaving(false);
      }
    })();
    saveRequest.current = request;
    return request;
  }, [reportId, token]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (!doc) return;
    const exists = (item: ComponentSelection) =>
      doc.layout.bands.some(
        (band) =>
          band.id === item.bandId &&
          band.components.some(
            (component) => component.id === item.componentId,
          ),
      );
    setComponentSelections((items) =>
      items.every(exists) ? items : items.filter(exists),
    );
    if (
      (selection.kind === "component" && !exists(selection)) ||
      (selection.kind === "band" &&
        !doc.layout.bands.some((band) => band.id === selection.bandId)) ||
      (selection.kind === "componentGroup" &&
        !doc.layout.componentGroups.some(
          (group) => group.id === selection.groupId,
        )) ||
      (selection.kind === "group" &&
        !doc.groups.some((group) => group.id === selection.groupId)) ||
      (selection.kind === "parameter" &&
        !doc.parameters.some((item) => item.name === selection.name)) ||
      (selection.kind === "variable" &&
        !doc.variables.some((item) => item.name === selection.name)) ||
      (selection.kind === "field" &&
        !doc.fields.some((item) => item.name === selection.name))
    )
      setSelection({ kind: "page" });
  }, [doc, selection]);
  const removeSelected = useCallback(
    (items = componentSelections) => {
      if (!doc || !items.length) return;
      const idsByBand = new Map<string, Set<string>>();
      for (const item of items) {
        if (!idsByBand.has(item.bandId)) idsByBand.set(item.bandId, new Set());
        idsByBand.get(item.bandId)!.add(item.componentId);
      }
      commit({
        ...doc,
        layout: {
          ...doc.layout,
          bands: doc.layout.bands.map((b) =>
            idsByBand.has(b.id)
              ? {
                  ...b,
                  components: b.components.filter(
                    (c) => !idsByBand.get(b.id)!.has(c.id),
                  ),
                }
              : b,
          ),
          componentGroups: doc.layout.componentGroups
            .map((g) => ({
              ...g,
              componentIds: g.componentIds.filter(
                (cid) => !idsByBand.get(g.bandId)?.has(cid),
              ),
            }))
            .filter((g) => g.componentIds.length > 1),
        },
      });
      setComponentSelections([]);
      setSelection({ kind: "page" });
    },
    [commit, componentSelections, doc],
  );
  const duplicate = useCallback(
    (items = componentSelections) => {
      if (!doc || !items.length) return;
      let next = doc;
      const additions: ComponentSelection[] = [];
      for (const item of items) {
        const band = next.layout.bands.find((b) => b.id === item.bandId);
        const source = band?.components.find((c) => c.id === item.componentId);
        if (!source || !band) continue;
        const copy = boundedComponent(
          {
            ...structuredClone(source),
            id: id("component"),
            x: source.x + 12,
            y: source.y + 12,
          },
          band,
          doc.pageConfig,
        );
        next = updateBand(next, item.bandId, {
          components: [
            ...(next.layout.bands.find((b) => b.id === item.bandId)
              ?.components ?? []),
            copy,
          ],
        });
        additions.push({ bandId: item.bandId, componentId: copy.id });
      }
      commit(next);
      setComponentSelections(additions);
      setSelection(
        additions.length === 1
          ? { kind: "component", ...additions[0] }
          : { kind: "page" },
      );
    },
    [commit, componentSelections, doc],
  );
  const copy = useCallback(
    (items = componentSelections) => {
      if (!doc) return;
      clipboard.current = items.flatMap((item) => {
        const component = doc.layout.bands
          .find((band) => band.id === item.bandId)
          ?.components.find((candidate) => candidate.id === item.componentId);
        return component
          ? [{ bandId: item.bandId, component: structuredClone(component) }]
          : [];
      });
      toast.info(`${clipboard.current.length} componente(s) copiado(s).`);
    },
    [componentSelections, doc],
  );
  const paste = useCallback(
    (targetBand?: string) => {
      if (!doc || !clipboard.current.length) return;
      let next = doc;
      const selections: ComponentSelection[] = [];
      for (const entry of clipboard.current) {
        const bandId = targetBand ?? entry.bandId;
        const band = next.layout.bands.find((b) => b.id === bandId);
        if (!band) continue;
        const copy = boundedComponent(
          {
            ...structuredClone(entry.component),
            id: id("component"),
            x: entry.component.x + 16,
            y: entry.component.y + 16,
          },
          band,
          doc.pageConfig,
        );
        next = updateBand(next, bandId, {
          components: [...band.components, copy],
        });
        selections.push({ bandId, componentId: copy.id });
      }
      commit(next);
      setComponentSelections(selections);
      setSelection(
        selections.length === 1
          ? { kind: "component", ...selections[0] }
          : { kind: "page" },
      );
    },
    [commit, doc],
  );
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        queryOpen ||
        previewOpen ||
        metadata ||
        publishing ||
        menu ||
        target.closest('[role="dialog"]')
      )
        return;
      const ctrl = event.ctrlKey || event.metaKey;
      if (ctrl && event.key.toLowerCase() === "s") {
        event.preventDefault();
        target.blur();
        window.setTimeout(() => void save(), 0);
        return;
      }
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
        target.isContentEditable ||
        target.closest(".monaco-editor")
      )
        return;
      if (event.key === "Delete") {
        event.preventDefault();
        removeSelected();
      } else if (ctrl && event.key.toLowerCase() === "d") {
        event.preventDefault();
        duplicate();
      } else if (ctrl && event.key.toLowerCase() === "c") {
        event.preventDefault();
        copy();
      } else if (ctrl && event.key.toLowerCase() === "v") {
        event.preventDefault();
        paste(
          selection.kind === "band" || selection.kind === "component"
            ? selection.bandId
            : undefined,
        );
      } else if (ctrl && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (ctrl && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      } else if (event.key === "Escape") {
        setComponentSelections([]);
        setSelection({ kind: "page" });
        setMenu(null);
      } else if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
          event.key,
        ) &&
        doc &&
        componentSelections.length
      ) {
        event.preventDefault();
        const delta = event.shiftKey ? 10 : 1;
        commit(
          moveComponents(
            doc,
            componentSelections,
            event.key === "ArrowLeft"
              ? -delta
              : event.key === "ArrowRight"
                ? delta
                : 0,
            event.key === "ArrowUp"
              ? -delta
              : event.key === "ArrowDown"
                ? delta
                : 0,
          ),
        );
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [
    commit,
    componentSelections,
    copy,
    doc,
    duplicate,
    paste,
    redo,
    removeSelected,
    save,
    undo,
    queryOpen,
    previewOpen,
    metadata,
    publishing,
    menu,
    selection,
  ]);
  if (!doc || !draft)
    return (
      <Layout title="Report Designer">
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-neutral-900 dark:text-neutral-100">
          {loadError ? (
            <>
              <p role="alert">{loadError}</p>
              <DefaultButton
                onClick={() => setLoadAttempt((attempt) => attempt + 1)}
              >
                Tentar novamente
              </DefaultButton>
            </>
          ) : (
            "Carregando Designer..."
          )}
        </div>
      </Layout>
    );
  const updateSelection = (next: Selection) => {
    setSelection(next);
    if (next.kind === "component")
      setComponentSelections([
        { bandId: next.bandId, componentId: next.componentId },
      ]);
    else if (next.kind === "componentGroup") {
      const group = doc.layout.componentGroups.find(
        (candidate) => candidate.id === next.groupId,
      );
      setComponentSelections(
        group
          ? group.componentIds.map((componentId) => ({
              bandId: group.bandId,
              componentId,
            }))
          : [],
      );
    } else setComponentSelections([]);
    setLeftTab("inspector");
  };
  const setSelections = (items: ComponentSelection[]) => {
    setComponentSelections(items);
    if (items.length === 1) setSelection({ kind: "component", ...items[0] });
    else {
      const group =
        items.length > 1
          ? doc.layout.componentGroups.find(
              (candidate) =>
                candidate.componentIds.length === items.length &&
                items.every(
                  (item) =>
                    item.bandId === candidate.bandId &&
                    candidate.componentIds.includes(item.componentId),
                ),
            )
          : undefined;
      setSelection(
        group
          ? { kind: "componentGroup", groupId: group.id }
          : { kind: "page" },
      );
    }
  };
  const fitBand = (bandId: string) => {
    const band = doc.layout.bands.find((b) => b.id === bandId);
    if (band)
      commit(
        updateBand(doc, bandId, {
          height: Math.max(
            8,
            ...band.components.map((c) => c.y + c.height + 4),
          ),
        }),
      );
  };
  const addComponent = (bandId: string, type: ComponentType) => {
    const band = doc.layout.bands.find((b) => b.id === bandId);
    if (!band) return;
    const component = boundedComponent(
      createComponent(type),
      band,
      doc.pageConfig,
    );
    commit(
      updateBand(doc, bandId, { components: [...band.components, component] }),
    );
    setSelections([{ bandId, componentId: component.id }]);
  };
  const groupSelected = (items = componentSelections) => {
    if (items.length < 2 || !items.every((s) => s.bandId === items[0].bandId)) {
      toast.error("Selecione ao menos dois componentes da mesma Band.");
      return;
    }
    const group: ComponentGroup = {
      id: id("group"),
      name: `Grupo ${doc.layout.componentGroups.length + 1}`,
      bandId: items[0].bandId,
      componentIds: items.map((s) => s.componentId),
      locked: false,
      visible: true,
    };
    commit({
      ...doc,
      layout: {
        ...doc.layout,
        componentGroups: [
          ...doc.layout.componentGroups.map((existing) => ({
            ...existing,
            componentIds:
              existing.bandId === group.bandId
                ? existing.componentIds.filter(
                    (componentId) => !group.componentIds.includes(componentId),
                  )
                : existing.componentIds,
          })),
          group,
        ],
      },
    });
    setSelection({ kind: "componentGroup", groupId: group.id });
  };
  const ungroup = (groupId?: string, items = componentSelections) => {
    const target =
      groupId ??
      (selection.kind === "componentGroup"
        ? selection.groupId
        : doc.layout.componentGroups.find(
            (g) =>
              items.length > 0 &&
              items.every(
                (s) =>
                  s.bandId === g.bandId &&
                  g.componentIds.includes(s.componentId),
              ),
          )?.id);
    if (target)
      commit({
        ...doc,
        layout: {
          ...doc.layout,
          componentGroups: doc.layout.componentGroups.filter(
            (g) => g.id !== target,
          ),
        },
      });
  };
  const zAction = (
    action: "front" | "back" | "forward" | "backward",
    items = componentSelections,
  ) => {
    if (!items.length) return;
    let next = doc;
    for (const item of items) {
      const band = next.layout.bands.find((b) => b.id === item.bandId);
      const c = band?.components.find((c) => c.id === item.componentId);
      if (!band || !c || c.locked) continue;
      const values = band.components.map((x) => x.zIndex);
      const z =
        action === "front"
          ? Math.max(...values) + 1
          : action === "back"
            ? Math.min(...values) - 1
            : action === "forward"
              ? c.zIndex + 1
              : c.zIndex - 1;
      next = updateComponent(next, item.bandId, item.componentId, {
        zIndex: z,
      });
    }
    commit(next);
  };
  const align = (action: AlignAction, items = componentSelections) =>
    commit(alignComponents(doc, items, action));
  const componentMenu = (
    event: MouseEvent,
    bandId: string,
    componentId?: string,
  ) => {
    event.preventDefault();
    const component = doc.layout.bands
      .find((b) => b.id === bandId)
      ?.components.find((c) => c.id === componentId);
    if (!component) return;
    const items = componentSelections.some(
      (item) => item.bandId === bandId && item.componentId === componentId,
    )
      ? componentSelections
      : [{ bandId, componentId: component.id }];
    setSelections(items);
    const multi = items.length > 1;
    const sameBand = items.every((item) => item.bandId === bandId);
    const selectedGroup = doc.layout.componentGroups.find((group) =>
      items.every(
        (item) =>
          item.bandId === group.bandId &&
          group.componentIds.includes(item.componentId),
      ),
    );
    const actions: MenuAction[] = [];
    if (!multi && component)
      actions.push(
        { label: "Edit Properties", onClick: () => setRightCollapsed(false) },
        { label: "Duplicate", onClick: () => duplicate(items) },
        { label: "Delete", danger: true, onClick: () => removeSelected(items) },
        { label: "Copy", onClick: () => copy(items) },
        {
          label: "Copy Style",
          onClick: () => {
            styleClipboard.current = structuredClone(component.style);
          },
        },
        {
          label: "Paste Style",
          disabled: !styleClipboard.current,
          onClick: () =>
            commit(
              updateComponent(doc, bandId, component.id, {
                style: structuredClone(styleClipboard.current!),
              }),
            ),
        },
        {
          label: component.locked ? "Unlock" : "Lock",
          onClick: () =>
            commit(
              updateComponent(doc, bandId, component.id, {
                locked: !component.locked,
              }),
            ),
        },
        {
          label: component.visible ? "Hide" : "Show",
          onClick: () =>
            commit(
              updateComponent(doc, bandId, component.id, {
                visible: !component.visible,
              }),
            ),
        },
        {
          label: "Bring to Front",
          separator: true,
          onClick: () => zAction("front", items),
        },
        { label: "Send to Back", onClick: () => zAction("back", items) },
        { label: "Bring Forward", onClick: () => zAction("forward", items) },
        { label: "Send Backward", onClick: () => zAction("backward", items) },
      );
    for (const [label, action] of [
      ["Align Left", "left"],
      ["Align Center", "center"],
      ["Align Right", "right"],
      ["Align Top", "top"],
      ["Align Middle", "middle"],
      ["Align Bottom", "bottom"],
      ["Distribute Horizontal", "distributeH"],
      ["Distribute Vertical", "distributeV"],
      ["Same Width", "sameWidth"],
      ["Same Height", "sameHeight"],
      ["Same Size", "sameSize"],
    ] as Array<[string, AlignAction]>)
      actions.push({
        label,
        onClick: () => align(action, items),
        disabled:
          !sameBand || (action.startsWith("distribute") && items.length < 3),
        separator: label === "Align Left",
      });
    actions.push(
      {
        label: "Group",
        disabled: items.length < 2 || !sameBand,
        onClick: () => groupSelected(items),
      },
      {
        label: "Ungroup",
        disabled: !selectedGroup,
        onClick: () => ungroup(selectedGroup?.id, items),
      },
      {
        label: "Delete selected",
        danger: true,
        onClick: () => removeSelected(items),
      },
      {
        label: "Lock selected",
        onClick: () => {
          let next = doc;
          for (const s of items)
            next = updateComponent(next, s.bandId, s.componentId, {
              locked: true,
            });
          commit(next);
        },
      },
      {
        label: "Hide selected",
        onClick: () => {
          let next = doc;
          for (const s of items)
            next = updateComponent(next, s.bandId, s.componentId, {
              visible: false,
            });
          commit(next);
        },
      },
    );
    setMenu({
      x: event.clientX,
      y: event.clientY,
      title: multi
        ? `${items.length} componentes`
        : component
          ? componentLabels[component.type]
          : "Component",
      actions,
    });
  };
  const bandMenu = (event: MouseEvent, bandId: string) => {
    event.preventDefault();
    const band = doc.layout.bands.find((b) => b.id === bandId);
    if (!band) return;
    updateSelection({ kind: "band", bandId });
    const actions: MenuAction[] = [
      {
        label: "Band Properties",
        onClick: () => {
          setSelection({ kind: "band", bandId });
          setRightCollapsed(false);
        },
      },
      {
        label: "Paste",
        disabled: !clipboard.current.length,
        onClick: () => paste(bandId),
      },
      { label: "Adjust Height to Content", onClick: () => fitBand(bandId) },
      {
        label: band.enabled ? "Hide" : "Show",
        disabled: band.id === "detail",
        onClick: () =>
          commit(updateBand(doc, bandId, { enabled: !band.enabled })),
      },
      {
        label: "Remove Band",
        danger: true,
        disabled: band.id === "detail" || band.type.startsWith("group"),
        onClick: () =>
          commit({
            ...doc,
            layout: {
              ...doc.layout,
              bands: doc.layout.bands.filter((b) => b.id !== bandId),
            },
          }),
      },
    ];
    for (const type of Object.keys(componentLabels) as ComponentType[])
      actions.push({
        label: `Add ${componentLabels[type]}`,
        separator: type === "staticText",
        onClick: () => addComponent(bandId, type),
      });
    setMenu({
      x: event.clientX,
      y: event.clientY,
      title: bandLabels[band.type] ?? band.type,
      actions,
    });
  };
  const inspectorAction = (
    kind: string,
    action: string,
    identifier?: string,
  ) => {
    if (kind === "band" && action === "restore" && identifier) {
      restoreBand(identifier);
      return;
    }
    if (
      action === "add" &&
      (kind === "parameter" || kind === "variable" || kind === "group")
    )
      setMetadata({ kind });
    else if (action === "edit") {
      if (kind === "parameter")
        setMetadata({
          kind,
          value: doc.parameters.find((p) => p.name === identifier),
        });
      if (kind === "variable")
        setMetadata({
          kind,
          value: doc.variables.find((v) => v.name === identifier),
        });
      if (kind === "field")
        setMetadata({
          kind,
          value: doc.fields.find((f) => f.name === identifier),
        });
      if (kind === "group")
        setMetadata({
          kind,
          value: doc.groups.find((g) => g.id === identifier),
        });
    }
  };
  const inspectorContext = (event: MouseEvent, item: Selection) => {
    event.preventDefault();
    updateSelection(item);
    let actions: MenuAction[] = [];
    if (item.kind === "parameter") {
      const p = doc.parameters.find((p) => p.name === item.name)!;
      actions = [
        {
          label: "Edit",
          onClick: () => setMetadata({ kind: "parameter", value: p }),
        },
        {
          label: "Duplicate",
          onClick: () =>
            commit({
              ...doc,
              parameters: [
                ...doc.parameters,
                {
                  ...p,
                  id: id("parameter"),
                  name: `${p.name}_copy`,
                  label: `${p.label} Copy`,
                },
              ],
            }),
        },
        {
          label: `Copy $P{${p.name}}`,
          onClick: () => void navigator.clipboard.writeText(`$P{${p.name}}`),
        },
        {
          label: "Delete",
          danger: true,
          onClick: () =>
            commit({
              ...doc,
              parameters: doc.parameters.filter((x) => x.name !== p.name),
            }),
        },
      ];
    }
    if (item.kind === "variable") {
      const v = doc.variables.find((v) => v.name === item.name)!;
      actions = [
        {
          label: "Edit",
          onClick: () => setMetadata({ kind: "variable", value: v }),
        },
        {
          label: "Duplicate",
          onClick: () =>
            commit({
              ...doc,
              variables: [
                ...doc.variables,
                { ...v, id: id("variable"), name: `${v.name}_copy` },
              ],
            }),
        },
        {
          label: `Copy $V{${v.name}}`,
          onClick: () => void navigator.clipboard.writeText(`$V{${v.name}}`),
        },
        {
          label: "Delete",
          danger: true,
          onClick: () =>
            commit({
              ...doc,
              variables: doc.variables.filter((x) => x.name !== v.name),
            }),
        },
      ];
    }
    if (item.kind === "field") {
      actions = [
        {
          label: "Edit metadata",
          onClick: () =>
            setMetadata({
              kind: "field",
              value: doc.fields.find((f) => f.name === item.name),
            }),
        },
        {
          label: `Copy $F{${item.name}}`,
          onClick: () => void navigator.clipboard.writeText(`$F{${item.name}}`),
        },
        {
          label: "Update using Report Query",
          onClick: () => setQueryOpen(true),
        },
      ];
    }
    if (item.kind === "group") {
      const g = doc.groups.find((g) => g.id === item.groupId)!;
      actions = [
        {
          label: "Edit",
          onClick: () => setMetadata({ kind: "group", value: g }),
        },
        { label: "Move Up", onClick: () => reorderGroup(g.id, -1) },
        { label: "Move Down", onClick: () => reorderGroup(g.id, 1) },
        {
          label: "Delete",
          danger: true,
          onClick: () =>
            commit({
              ...doc,
              groups: doc.groups.filter((x) => x.id !== g.id),
              variables: doc.variables.map((variable) =>
                variable.resetType === "group" &&
                variable.resetGroupName === g.name
                  ? {
                      ...variable,
                      resetType: "report" as const,
                      resetGroupName: undefined,
                    }
                  : variable,
              ),
              layout: {
                ...doc.layout,
                bands: doc.layout.bands.filter(
                  (b) => b.id !== g.headerBand.id && b.id !== g.footerBand.id,
                ),
              },
            }),
        },
      ];
    }
    if (item.kind === "component")
      return componentMenu(event, item.bandId, item.componentId);
    if (item.kind === "band") return bandMenu(event, item.bandId);
    if (item.kind === "componentGroup") {
      const g = doc.layout.componentGroups.find((g) => g.id === item.groupId)!;
      actions = [
        { label: "Ungroup", onClick: () => ungroup(g.id) },
        {
          label: g.locked ? "Unlock" : "Lock",
          onClick: () => {
            const locked = !g.locked;
            const next = updateBand(doc, g.bandId, {
              components: doc.layout.bands
                .find((band) => band.id === g.bandId)!
                .components.map((component) =>
                  g.componentIds.includes(component.id)
                    ? { ...component, locked }
                    : component,
                ),
            });
            commit({
              ...next,
              layout: {
                ...next.layout,
                componentGroups: next.layout.componentGroups.map((x) =>
                  x.id === g.id ? { ...x, locked } : x,
                ),
              },
            });
          },
        },
        {
          label: g.visible ? "Hide" : "Show",
          onClick: () => {
            const visible = !g.visible;
            const next = updateBand(doc, g.bandId, {
              components: doc.layout.bands
                .find((band) => band.id === g.bandId)!
                .components.map((component) =>
                  g.componentIds.includes(component.id)
                    ? { ...component, visible }
                    : component,
                ),
            });
            commit({
              ...next,
              layout: {
                ...next.layout,
                componentGroups: next.layout.componentGroups.map((x) =>
                  x.id === g.id ? { ...x, visible } : x,
                ),
              },
            });
          },
        },
      ];
    }
    setMenu({ x: event.clientX, y: event.clientY, title: item.kind, actions });
  };
  function reorderGroup(groupId: string, delta: number) {
    const index = doc!.groups.findIndex((g) => g.id === groupId);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= doc!.groups.length) return;
    const groups = [...doc!.groups];
    [groups[index], groups[target]] = [groups[target], groups[index]];
    commit({ ...doc!, groups });
  }
  const saveMetadata = (
    value: ReportParameter | ReportVariable | ReportGroup | ReportField,
  ) => {
    if (!metadata) return;
    if (metadata.kind === "parameter") {
      const p = value as ReportParameter;
      commit({
        ...doc,
        parameters: metadata.value
          ? doc.parameters.map((x) =>
              x.id === (metadata.value as ReportParameter).id
                ? { ...p, id: x.id }
                : x,
            )
          : [...doc.parameters, { ...p, id: id("parameter") }],
      });
    }
    if (metadata.kind === "variable") {
      const v = value as ReportVariable;
      commit({
        ...doc,
        variables: metadata.value
          ? doc.variables.map((x) =>
              x.id === (metadata.value as ReportVariable).id
                ? { ...v, id: x.id }
                : x,
            )
          : [...doc.variables, { ...v, id: id("variable") }],
      });
    }
    if (metadata.kind === "field") {
      const f = value as ReportField;
      commit({
        ...doc,
        fields: doc.fields.map((x) =>
          x.name === (metadata.value as ReportField).name
            ? { ...f, name: x.name }
            : x,
        ),
      });
    }
    if (metadata.kind === "group") {
      const existing = metadata.value as ReportGroup | undefined;
      const g = value as ReportGroup;
      if (existing) {
        const next = {
          ...existing,
          ...g,
          id: existing.id,
          headerBand: existing.headerBand,
          footerBand: existing.footerBand,
        };
        commit({
          ...doc,
          groups: doc.groups.map((x) => (x.id === existing.id ? next : x)),
          variables:
            existing.name === next.name
              ? doc.variables
              : doc.variables.map((variable) =>
                  variable.resetType === "group" &&
                  variable.resetGroupName === existing.name
                    ? { ...variable, resetGroupName: next.name }
                    : variable,
                ),
        });
      } else {
        const groupId = id("group");
        const header: ReportBand = {
          id: `group-header-${groupId}`,
          type: `groupHeader:${groupId}`,
          height: 48,
          enabled: true,
          components: [],
        };
        const footer: ReportBand = {
          id: `group-footer-${groupId}`,
          type: `groupFooter:${groupId}`,
          height: 40,
          enabled: true,
          components: [],
        };
        const next = {
          ...g,
          id: groupId,
          headerBand: header,
          footerBand: footer,
        };
        commit({
          ...doc,
          groups: [...doc.groups, next],
          layout: {
            ...doc.layout,
            bands: [...doc.layout.bands, header, footer],
          },
        });
      }
    }
    setMetadata(null);
  };
  const restoreBand = (key: string) => {
    const def = standardBands[key];
    if (def && !doc.layout.bands.some((b) => b.id === key))
      commit({
        ...doc,
        layout: {
          ...doc.layout,
          bands: [
            ...doc.layout.bands,
            {
              id: key,
              type: def.type,
              height: def.height,
              enabled: true,
              components: [],
            },
          ],
        },
      });
  };
  const editSelected = () => {
    if (selection.kind === "parameter")
      setMetadata({
        kind: "parameter",
        value: doc.parameters.find((p) => p.name === selection.name),
      });
    if (selection.kind === "variable")
      setMetadata({
        kind: "variable",
        value: doc.variables.find((v) => v.name === selection.name),
      });
    if (selection.kind === "field")
      setMetadata({
        kind: "field",
        value: doc.fields.find((f) => f.name === selection.name),
      });
    if (selection.kind === "group")
      setMetadata({
        kind: "group",
        value: doc.groups.find((g) => g.id === selection.groupId),
      });
  };
  const publish = async () => {
    if (!canPublish || publishingRef.current || saveRequest.current) return;
    publishingRef.current = true;
    setPublishing(true);
    const generation = loadGeneration.current;
    try {
      if (dirty && !(await save())) return;
      const version = latestDraft.current?.version;
      if (!version) return;
      await reportBuilderApi.publish(token, reportId, {
        versionId: version.id,
        revision: version.revision,
      });
      if (generation !== loadGeneration.current) return;
      toast.success("Versão publicada.");
      // The published draft is immutable; the next edit must use the newly created draft.
      setLoadAttempt((attempt) => attempt + 1);
    } catch (e) {
      if (generation === loadGeneration.current)
        toast.error(e instanceof Error ? e.message : "Falha ao publicar.");
    } finally {
      publishingRef.current = false;
      setPublishing(false);
    }
  };
  return (
    <Layout title={`Designer · ${draft.report.name}`}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-900 shadow-sm dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100">
        <fieldset
          disabled={publishing}
          className="m-0 flex min-h-0 min-w-0 flex-1 flex-col border-0 p-0"
        >
          <header
            className={`shrink-0 border-b border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900 ${topCollapsed ? "h-8" : "px-3 py-2"}`}
          >
            {topCollapsed ? (
              <button
                className="flex h-full w-full items-center justify-center text-xs text-neutral-500"
                onClick={() => setTopCollapsed(false)}
              >
                Mostrar topbar
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    title="Voltar"
                    onClick={() =>
                      dirty
                        ? setLeaveOpen(true)
                        : navigate("/configuracoes/relatorios")
                    }
                  >
                    <ArrowBackIcon />
                  </button>
                  <div>
                    <div className="text-xs text-neutral-500">
                      DRAFT v{draft.version.version} · revisão{" "}
                      {draft.version.revision}
                      {dirty ? " · alterações não salvas" : ""}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <DefaultButton
                    variant="secondary"
                    iconLeft={<CodeIcon />}
                    onClick={() => setQueryOpen(true)}
                  >
                    Report Query
                  </DefaultButton>
                  <DefaultButton
                    variant="secondary"
                    iconLeft={<PreviewIcon />}
                    disabled={saving || publishing}
                    onClick={() =>
                      void (async () => {
                        if (dirty && !(await save())) return;
                        setPreviewOpen(true);
                      })()
                    }
                  >
                    Preview
                  </DefaultButton>
                  <button
                    title="Desfazer (Ctrl+Z)"
                    disabled={!past.length}
                    onClick={undo}
                    className="disabled:opacity-30"
                  >
                    <UndoIcon />
                  </button>
                  <button
                    title="Refazer (Ctrl+Y)"
                    disabled={!future.length}
                    onClick={redo}
                    className="disabled:opacity-30"
                  >
                    <RedoIcon />
                  </button>
                  <button
                    title="Zoom out"
                    disabled={zoom <= 0.25}
                    className="disabled:opacity-30"
                    onClick={() =>
                      setZoom((v) =>
                        Math.max(0.25, Math.round((v - 0.1) * 100) / 100),
                      )
                    }
                  >
                    <ZoomOutIcon />
                  </button>
                  <span className="w-12 text-center text-xs">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    title="Zoom in"
                    disabled={zoom >= 2}
                    className="disabled:opacity-30"
                    onClick={() =>
                      setZoom((v) =>
                        Math.min(2, Math.round((v + 0.1) * 100) / 100),
                      )
                    }
                  >
                    <ZoomInIcon />
                  </button>
                  <DefaultButton
                    disabled={saving || publishing || !dirty}
                    iconLeft={<SaveIcon />}
                    onClick={() => void save()}
                  >
                    {saving ? "Salvando..." : "Salvar"}
                  </DefaultButton>
                  {canPublish && (
                    <DefaultButton
                      variant="secondary"
                      iconLeft={<PublishIcon />}
                      disabled={saving || publishing}
                      onClick={() => void publish()}
                    >
                      {publishing ? "Publicando..." : "Publicar"}
                    </DefaultButton>
                  )}
                  <button
                    title="Minimizar topbar"
                    onClick={() => setTopCollapsed(true)}
                  >
                    <ChevronLeftIcon sx={{ transform: "rotate(90deg)" }} />
                  </button>
                </div>
              </div>
            )}
          </header>
          <div
            className={`flex min-h-0 flex-1 ${publishing ? "pointer-events-none" : ""}`}
            aria-busy={publishing}
          >
            <div className="relative flex shrink-0">
              <PaletteInspector
                collapsed={leftCollapsed}
                tab={leftTab}
                onTab={(tab) => {
                  setLeftTab(tab);
                  setLeftCollapsed(false);
                }}
                document={doc}
                selection={selection}
                onSelect={updateSelection}
                onAction={inspectorAction}
                onContext={inspectorContext}
              />
              <button
                title={
                  leftCollapsed
                    ? "Expandir painel esquerdo"
                    : "Recolher painel esquerdo"
                }
                onClick={() => setLeftCollapsed((v) => !v)}
                className="absolute -right-3 top-3 z-30 rounded-full border bg-white shadow dark:bg-neutral-800"
              >
                {leftCollapsed ? (
                  <ChevronRightIcon fontSize="small" />
                ) : (
                  <ChevronLeftIcon fontSize="small" />
                )}
              </button>
            </div>
            <DesignerCanvas
              document={doc}
              zoom={zoom}
              selections={componentSelections}
              onSelections={setSelections}
              onChange={commit}
              onBandSelect={(bandId) => {
                setComponentSelections([]);
                setSelection({ kind: "band", bandId });
                setLeftTab("inspector");
              }}
              onContext={(e, kind, bandId, componentId) =>
                kind === "component"
                  ? componentMenu(e, bandId, componentId)
                  : bandMenu(e, bandId)
              }
            />
            <div className="relative flex shrink-0">
              <button
                title={
                  rightCollapsed
                    ? "Expandir propriedades"
                    : "Recolher propriedades"
                }
                onClick={() => setRightCollapsed((v) => !v)}
                className="absolute -left-3 top-3 z-30 rounded-full border bg-white shadow dark:bg-neutral-800"
              >
                {rightCollapsed ? (
                  <ChevronLeftIcon fontSize="small" />
                ) : (
                  <ChevronRightIcon fontSize="small" />
                )}
              </button>
              <PropertiesPanel
                collapsed={rightCollapsed}
                document={doc}
                selection={selection}
                onChange={commit}
                onEditMetadata={editSelected}
              />
            </div>
          </div>
          <footer className="flex h-7 shrink-0 items-center justify-between gap-2 overflow-hidden border-t border-neutral-200 px-3 text-xs text-neutral-500 dark:border-neutral-700">
            <span>{componentSelections.length} selecionado(s)</span>
            <span>
              {doc.layout.bands.length} Bands · {doc.parameters.length}{" "}
              Parameters · {doc.fields.length} Fields · {doc.variables.length}{" "}
              Variables
            </span>
            <span className="hidden xl:inline">
              Alt + arrastar para mover a página
            </span>
          </footer>
        </fieldset>
        {queryOpen && (
          <ReportQueryModal
            open
            reportId={reportId}
            token={token}
            document={doc}
            onClose={() => setQueryOpen(false)}
            onSave={(sqlText, fields) =>
              commit({ ...doc, sqlText, fields: fields ?? doc.fields })
            }
          />
        )}
        <MetadataDialog
          open={Boolean(metadata)}
          kind={metadata?.kind ?? "parameter"}
          value={metadata?.value}
          token={token}
          fields={doc.fields}
          groups={doc.groups}
          reservedNames={
            metadata?.kind === "parameter"
              ? doc.parameters.map((item) => item.name)
              : metadata?.kind === "variable"
                ? doc.variables.map((item) => item.name)
                : metadata?.kind === "group"
                  ? doc.groups.map((item) => item.name)
                  : []
          }
          onClose={() => setMetadata(null)}
          onSave={saveMetadata}
        />
        {previewOpen && (
          <ReportDialog
            title={`Prévia · v${draft.version.version} · revisão ${draft.version.revision}`}
            onClose={() => setPreviewOpen(false)}
            fullHeight
          >
            <ReportPreviewPanel
              parameters={doc.parameters}
              loadOptions={(parameter, signal) =>
                reportBuilderApi.draftOptions(
                  token,
                  reportId,
                  parameter.name,
                  undefined,
                  signal,
                )
              }
              onPreview={(parameters, signal) =>
                reportBuilderApi.previewDraft(
                  token,
                  reportId,
                  parameters,
                  signal,
                )
              }
              onPdf={(parameters, signal) =>
                reportBuilderApi.pdfDraft(token, reportId, parameters, signal)
              }
            />
          </ReportDialog>
        )}
        {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
        {leaveOpen && (
          <ReportDialog
            title="Sair do Designer?"
            onClose={() => setLeaveOpen(false)}
          >
            <p className="text-sm">
              As alterações não salvas serão descartadas.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <DefaultButton
                variant="secondary"
                onClick={() => setLeaveOpen(false)}
              >
                Continuar editando
              </DefaultButton>
              <DefaultButton
                onClick={() => navigate("/configuracoes/relatorios")}
              >
                Sair sem salvar
              </DefaultButton>
            </div>
          </ReportDialog>
        )}
      </div>
    </Layout>
  );
}
