import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AddLinkIcon from "@mui/icons-material/AddLink";
import DeleteForeverIcon from "@mui/icons-material/DeleteForever";
import SaveIcon from "@mui/icons-material/Save";
import TvOffIcon from "@mui/icons-material/TvOff";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../components/Layout";
import PermissionGate from "../../../components/PermissionGate";
import Tag from "../../../components/Tag";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import DefaultTextarea from "../../../components/inputs/DefaultTextarea";
import StoreSelect from "../../../components/inputs/StoreSelect";
import { fieldLabelClass } from "../../../components/inputs/styles";
import ContentLoader from "../../../components/loading/ContentLoader";
import ConfirmModal from "../../../components/modals/ConfirmModal";
import { useAuth } from "../../../hooks/useAuth";
import {
  hasPermission,
  type PermissionBag,
} from "../../../services/permission";
import { ValueEditor } from "../parameters/components/ValueEditors";
import { displaysApi } from "./api";
import DisplayPlaylistsSection from "./DisplayPlaylistsSection";
import DisplayPairingModal from "./DisplayPairingModal";
import DisplayProductListingsSection from "./DisplayProductListingsSection";
import DisplayThemePreview from "./DisplayThemePreview";
import { listBrazilCities, listBrazilStates } from "./brazil-locations-api";
import {
  connectionClassName,
  connectionLabel,
  formatBytes,
  formatPercentage,
  storageHealthClassName,
  storageHealthLabel,
} from "./diagnostics-presentation";
import type {
  BrazilCity,
  BrazilState,
  DisplayDetail,
  DisplayStatus,
  DisplayTheme,
  UpdateDisplayConfigurationInput,
} from "./types";

const VIEW_PERMISSION = "displays:consultar";
const EDIT_PERMISSION = "displays:editar";
const LINK_PERMISSION = "displays:vincular";
const MEDIA_VIEW_PERMISSION = "display-media:consultar";
const PRODUCT_LISTING_VIEW_PERMISSION = "display-product-listings:consultar";

type TabKey = "general" | "playlists" | "products" | "diagnostics";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "general", label: "Geral" },
  { key: "playlists", label: "Playlists" },
  { key: "products", label: "Produtos" },
  { key: "diagnostics", label: "Diagnóstico" },
];

const THEME_OPTIONS: Array<{ value: DisplayTheme; label: string }> = [
  { value: "DEFAULT", label: "Padrão" },
  { value: "BAKERY", label: "Padaria" },
  { value: "ROTISSERIE", label: "Rotisseria" },
  { value: "PRODUCE", label: "FLV" },
  { value: "BUTCHERY", label: "Açougue" },
];

type FormState = {
  name: string;
  storeId: number | null;
  locationState: string;
  locationCityCode: string;
  listTransitionSeconds: string;
  promoTransitionSeconds: string;
  theme: DisplayTheme;
  footerText: string;
  verticalLayout: boolean;
  showLogo: boolean;
  promotionalOnly: boolean;
  showNews: boolean;
};

function formFromDisplay(display: DisplayDetail): FormState {
  return {
    name: display.name ?? "",
    storeId: display.configuration.storeId,
    locationState: display.configuration.locationState ?? "",
    locationCityCode: display.configuration.locationCityCode
      ? String(display.configuration.locationCityCode)
      : "",
    listTransitionSeconds: String(display.configuration.listTransitionSeconds),
    promoTransitionSeconds: String(
      display.configuration.promoTransitionSeconds,
    ),
    theme: display.configuration.theme,
    footerText: display.configuration.footerText ?? "",
    verticalLayout: display.configuration.verticalLayout,
    showLogo: display.configuration.showLogo,
    promotionalOnly: display.configuration.promotionalOnly,
    showNews: display.configuration.showNews,
  };
}

function formatDateTime(value: string | null) {
  return value ? new Date(value).toLocaleString("pt-BR") : "-";
}

function formatDateTimeInZone(value: string | null, timeZone: string | null) {
  if (!value) return "-";
  try {
    return new Date(value).toLocaleString("pt-BR", {
      ...(timeZone ? { timeZone } : {}),
    });
  } catch {
    return formatDateTime(value);
  }
}

function statusLabel(status: DisplayStatus) {
  if (status === "LINKED") return "Vinculado";
  return "Não vinculado";
}

function statusClassName(status: DisplayStatus) {
  if (status === "LINKED") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
  }
  return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
}

function Section({
  title,
  description,
  children,
  danger = false,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <section
      className={`rounded-2xl border bg-white p-5 shadow-sm dark:bg-pilar-default-bg2-dark ${
        danger
          ? "border-red-200 dark:border-red-500/30"
          : "border-neutral-200 dark:border-neutral-700"
      }`}
    >
      <div className="mb-5 border-b border-neutral-200 pb-3 dark:border-neutral-700">
        <h2
          className={`text-base font-semibold ${
            danger
              ? "text-red-700 dark:text-red-300"
              : "text-neutral-900 dark:text-neutral-100"
          }`}
        >
          {title}
        </h2>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          {description}
        </p>
      </div>
      {children}
    </section>
  );
}

function DiagnosticGroup({
  title,
  children,
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-neutral-200 bg-neutral-50/80 p-4 dark:border-neutral-700 dark:bg-neutral-900/35 ${className}`}
    >
      <p className="mb-3 text-xs font-bold tracking-[0.12em] text-pilar-green uppercase dark:text-emerald-300">
        {title}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function DiagnosticValue({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{label}</p>
      <p className="mt-0.5 break-words text-sm font-semibold text-neutral-800 dark:text-neutral-100">
        {value}
      </p>
    </div>
  );
}

function orientationLabel(
  orientation: "LANDSCAPE" | "PORTRAIT" | "SQUARE" | "UNKNOWN",
) {
  if (orientation === "LANDSCAPE") return "Horizontal";
  if (orientation === "PORTRAIT") return "Vertical";
  if (orientation === "SQUARE") return "Quadrada";
  return "-";
}

function playerStateLabel(
  state: DisplayDetail["diagnostics"]["player"]["state"],
) {
  if (state === "PLAYING") return "Reproduzindo";
  if (state === "IDLE_NO_SCHEDULE") return "Sem conteúdo programado";
  if (state === "IDLE_NO_VALID_MEDIA") return "Aguardando conteúdo válido";
  if (state === "STARTING") return "Iniciando player";
  return "Sem informação";
}

function weatherStateLabel(
  state: DisplayDetail["diagnostics"]["weather"]["state"],
) {
  if (state === "UPDATED") return "Atualizado";
  if (state === "CACHED") return "Usando cache";
  if (state === "STALE_HIDDEN") return "Desatualizado e oculto";
  return "Indisponível";
}

function formatAge(seconds: number | null) {
  if (seconds === null) return "-";
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3_600) return `${Math.floor(seconds / 60)} min`;
  return `${Math.floor(seconds / 3_600)} h ${Math.floor((seconds % 3_600) / 60)} min`;
}

function SettingSwitch({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-neutral-50/80 p-4 dark:border-neutral-700 dark:bg-neutral-900/35">
      <div>
        <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-100">
          {label}
        </p>
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          {description}
        </p>
      </div>
      <ValueEditor
        type="BOOL"
        value={checked}
        disabled={disabled}
        ariaLabel={label}
        onChange={(value) => onChange(Boolean(value))}
      />
    </div>
  );
}

function positiveInteger(value: string, label: string): number {
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error(`${label} deve ser um número inteiro positivo.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`${label} deve ser um número inteiro positivo válido.`);
  }
  return parsed;
}

export default function DisplayDetailsPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { token, permissions, userId } = useAuth();
  const [display, setDisplay] = useState<DisplayDetail | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [states, setStates] = useState<BrazilState[]>([]);
  const [cities, setCities] = useState<BrazilCity[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [citiesLoading, setCitiesLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pairingOpen, setPairingOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("general");

  const permissionBag = useMemo(
    () => (permissions ?? []) as PermissionBag,
    [permissions],
  );
  const canEdit = userId === 0 || hasPermission(permissionBag, EDIT_PERMISSION);
  const canLink = userId === 0 || hasPermission(permissionBag, LINK_PERMISSION);
  const canAddPlaylists =
    canEdit &&
    (userId === 0 || hasPermission(permissionBag, MEDIA_VIEW_PERMISSION));
  const canAddProductListings =
    canEdit &&
    (userId === 0 ||
      hasPermission(permissionBag, PRODUCT_LISTING_VIEW_PERMISSION));
  const updateRevisions = useCallback(
    (configurationRevision: number, contentRevision: number) => {
      setDisplay((current) =>
        current &&
        (current.configurationRevision !== configurationRevision ||
          current.contentRevision !== contentRevision)
          ? {
              ...current,
              configurationRevision,
              contentRevision,
              diagnostics: {
                ...current.diagnostics,
                content: {
                  ...current.diagnostics.content,
                  configuredRevision: contentRevision,
                  status:
                    current.diagnostics.content.activeRevision ===
                    contentRevision
                      ? "SYNCHRONIZED"
                      : "PENDING",
                },
              },
            }
          : current,
      );
    },
    [],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    void Promise.all([
      displaysApi.get(token, id),
      listBrazilStates().catch((cause) => {
        if (active) {
          setLocationError(
            cause instanceof Error
              ? cause.message
              : "Não foi possível consultar os estados no IBGE.",
          );
        }
        return [];
      }),
    ])
      .then(([loadedDisplay, loadedStates]) => {
        if (!active) return;
        setDisplay(loadedDisplay);
        setForm(formFromDisplay(loadedDisplay));
        setStates(loadedStates);
      })
      .catch((cause) => {
        if (!active) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Não foi possível consultar o Display.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, token]);

  useEffect(() => {
    if (!form?.locationState) {
      setCities([]);
      setCitiesLoading(false);
      return;
    }

    let active = true;
    setCitiesLoading(true);
    setLocationError(null);
    void listBrazilCities(form.locationState)
      .then((loadedCities) => {
        if (active) setCities(loadedCities);
      })
      .catch((cause) => {
        if (!active) return;
        setCities([]);
        setLocationError(
          cause instanceof Error
            ? cause.message
            : "Não foi possível consultar os municípios no IBGE.",
        );
      })
      .finally(() => {
        if (active) setCitiesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [form?.locationState]);

  const stateOptions = useMemo(() => {
    const options = states.map((state) => ({
      value: state.code,
      label: `${state.name} (${state.code})`,
    }));
    const savedState = display?.configuration.locationState;
    if (savedState && !options.some((option) => option.value === savedState)) {
      options.push({ value: savedState, label: savedState });
    }
    return [{ value: "", label: "Selecione o estado" }, ...options];
  }, [display, states]);

  const effectiveCities = useMemo(() => {
    const options = [...cities];
    const saved = display?.configuration;
    if (
      saved &&
      saved.locationState === form?.locationState &&
      saved.locationCityCode &&
      saved.locationCityName &&
      !options.some((city) => city.id === saved.locationCityCode)
    ) {
      options.push({
        id: saved.locationCityCode,
        name: saved.locationCityName,
      });
    }
    return options.sort((left, right) =>
      left.name.localeCompare(right.name, "pt-BR"),
    );
  }, [cities, display, form?.locationState]);

  if (loading) {
    return (
      <Layout title="Configuração do Display">
        <div className="relative h-full min-h-[360px]">
          <ContentLoader open label="Consultando Display..." />
        </div>
      </Layout>
    );
  }

  if (error || !display || !form) {
    return (
      <Layout title="Configuração do Display">
        <div className="mx-auto max-w-3xl p-6">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
            {error ?? "Display não encontrado."}
          </div>
          <DefaultButton
            type="button"
            variant="secondary"
            className="mt-4 border border-neutral-300 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
            onClick={() => navigate("/configuracoes/displays")}
            iconLeft={<ArrowBackIcon fontSize="small" />}
          >
            Voltar para Displays
          </DefaultButton>
        </div>
      </Layout>
    );
  }

  function updateForm<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!display || !form || !canEdit || saving) return;

    try {
      const name = form.name.trim();
      if (!name) throw new Error("Informe o nome do Display.");
      const listTransitionSeconds = positiveInteger(
        form.listTransitionSeconds,
        "A transição da tela de listagem",
      );
      const promoTransitionSeconds = positiveInteger(
        form.promoTransitionSeconds,
        "A transição da imagem promocional",
      );

      const city = form.locationCityCode
        ? effectiveCities.find(
            (item) => String(item.id) === form.locationCityCode,
          )
        : null;
      if (form.locationState && !city) {
        throw new Error("Selecione uma cidade para o estado informado.");
      }

      const input: UpdateDisplayConfigurationInput = {
        name,
        storeId: form.storeId,
        locationState: form.locationState || null,
        locationCityCode: city?.id ?? null,
        locationCityName: city?.name ?? null,
        listTransitionSeconds,
        promoTransitionSeconds,
        theme: form.theme,
        footerText: form.footerText.trim() || null,
        verticalLayout: form.verticalLayout,
        showLogo: form.showLogo,
        promotionalOnly: form.promotionalOnly,
        showNews: form.showNews,
        expectedConfigurationRevision: display.configurationRevision,
      };

      setSaving(true);
      const updated = await displaysApi.update(token, display.id, input);
      setDisplay(updated);
      setForm(formFromDisplay(updated));
      toast.success("Configuração do Display salva.");
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : "Não foi possível salvar a configuração.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function unlink() {
    if (
      !display ||
      !display.device ||
      display.credentialVersion === null ||
      unlinking
    )
      return;
    setUnlinking(true);
    try {
      const updated = await displaysApi.unlink(
        token,
        display.id,
        display.credentialVersion,
      );
      toast.success(
        "TV desvinculada. A configuração do Display foi preservada.",
      );
      setDisplay(updated);
      setForm(formFromDisplay(updated));
      setUnlinkOpen(false);
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : "Não foi possível desvincular o Display.",
      );
      setUnlinkOpen(false);
    } finally {
      setUnlinking(false);
    }
  }

  async function deleteDisplay() {
    if (!display || deleting || !canEdit) return;
    setDeleting(true);
    try {
      await displaysApi.deleteDisplay(token, display.id);
      toast.success("Display excluído definitivamente.");
      navigate("/configuracoes/displays", { replace: true });
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : "Não foi possível excluir o Display.",
      );
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  const content = (
    <form
      onSubmit={save}
      className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 p-4 text-neutral-800 dark:text-neutral-100 md:p-6"
    >
      <div className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/configuracoes/displays")}
            className="cursor-pointer rounded-lg border border-neutral-300 p-2 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-800"
            aria-label="Voltar para Displays"
          >
            <ArrowBackIcon fontSize="small" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold">
                {display.name || "Display sem nome"}
              </h1>
              <Tag className={statusClassName(display.status)}>
                {statusLabel(display.status)}
              </Tag>
            </div>
            <p className="mt-1 font-mono text-xs text-neutral-500 dark:text-neutral-400">
              {display.device?.identifierMasked ?? "Sem TV vinculada"}
            </p>
          </div>
        </div>
        {canEdit && activeTab === "general" && (
          <DefaultButton
            type="submit"
            disabled={saving}
            iconLeft={<SaveIcon fontSize="small" />}
          >
            {saving ? "Salvando..." : "Salvar alterações"}
          </DefaultButton>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <div className="flex gap-1 overflow-x-auto border-b border-neutral-200 p-2 dark:border-neutral-700">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={[
                "whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold transition",
                activeTab === tab.key
                  ? "bg-pilar-green text-white"
                  : "cursor-pointer text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800",
              ].join(" ")}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "general" && (
        <div className="flex flex-col gap-4">
          <Section
            title="Informações gerais"
            description="Identificação administrativa e situação atual do equipamento."
          >
            <div className="grid gap-4 lg:grid-cols-3">
              <DefaultInput
                label="Nome *"
                value={form.name}
                onChange={(event) => updateForm("name", event.target.value)}
                maxLength={120}
                required
                disabled={!canEdit || saving}
                placeholder="Ex.: TV Padaria"
              />
              <div>
                <label className={fieldLabelClass}>Loja</label>
                <StoreSelect
                  value={form.storeId}
                  onChange={(storeId) => updateForm("storeId", storeId)}
                  placeholder="Selecione a loja..."
                  onlyActive
                  autoSelectIfSingle={false}
                  syncUrl={false}
                  disabled={!canEdit || saving}
                  className="w-full"
                />
              </div>
              {display.device ? (
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm dark:border-neutral-700 dark:bg-neutral-900/35">
                  <div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Vinculado em
                    </p>
                    <p className="mt-1 font-medium">
                      {formatDateTime(display.linkedAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Último acesso
                    </p>
                    <p className="mt-1 font-medium">
                      {formatDateTime(display.lastSeenAt)}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                  Este Display já pode ser configurado. Vincule uma TV quando
                  ela estiver disponível.
                </div>
              )}
            </div>
          </Section>

          <Section
            title="Localização"
            description="Municípios carregados da API oficial de Localidades do IBGE."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <DefaultSelect
                label="Estado"
                value={form.locationState}
                options={stateOptions}
                syncUrl={false}
                disabled={!canEdit || saving}
                onChangeValue={(value) => {
                  updateForm("locationState", String(value));
                  updateForm("locationCityCode", "");
                }}
              />
              <DefaultSelect
                label="Cidade"
                value={form.locationCityCode}
                options={[
                  {
                    value: "",
                    label: citiesLoading
                      ? "Consultando municípios..."
                      : form.locationState
                        ? "Selecione a cidade"
                        : "Selecione primeiro o estado",
                  },
                  ...effectiveCities.map((city) => ({
                    value: String(city.id),
                    label: city.name,
                  })),
                ]}
                syncUrl={false}
                disabled={
                  !canEdit || saving || citiesLoading || !form.locationState
                }
                onChangeValue={(value) =>
                  updateForm("locationCityCode", String(value))
                }
              />
            </div>
            {locationError && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                {locationError} Os demais campos continuam disponíveis; tente a
                localização novamente mais tarde.
              </p>
            )}
          </Section>

          <Section
            title="Exibição"
            description="Comportamento visual e tempos que serão usados pelo Display."
          >
            <div className="grid gap-4 lg:grid-cols-3">
              <div>
                <DefaultInput
                  label="Transição da tela de listagem *"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={form.listTransitionSeconds}
                  onChange={(event) =>
                    updateForm("listTransitionSeconds", event.target.value)
                  }
                  disabled={!canEdit || saving}
                />
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Tempo em segundos.
                </p>
              </div>
              <div>
                <DefaultInput
                  label="Transição da imagem promocional *"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={form.promoTransitionSeconds}
                  onChange={(event) =>
                    updateForm("promoTransitionSeconds", event.target.value)
                  }
                  disabled={!canEdit || saving}
                />
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Tempo em segundos.
                </p>
              </div>
              <DefaultSelect
                label="Tema"
                value={form.theme}
                options={THEME_OPTIONS}
                syncUrl={false}
                disabled={!canEdit || saving}
                onChangeValue={(value) =>
                  updateForm("theme", String(value) as DisplayTheme)
                }
              />
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <SettingSwitch
                label="Layout Vertical"
                description="Prepara o Display para uma tela em orientação vertical."
                checked={form.verticalLayout}
                disabled={!canEdit || saving}
                onChange={(value) => updateForm("verticalLayout", value)}
              />
              <SettingSwitch
                label="Exibir logo"
                description="Exibe a marca do PDT Connect no layout do Display."
                checked={form.showLogo}
                disabled={!canEdit || saving}
                onChange={(value) => updateForm("showLogo", value)}
              />
            </div>
          </Section>

          <Section
            title="Conteúdo"
            description="Preferências que serão consumidas pelas próximas etapas do PDT Display."
          >
            <DefaultTextarea
              label="Texto de rodapé"
              value={form.footerText}
              onChange={(event) => updateForm("footerText", event.target.value)}
              maxLength={280}
              rows={3}
              disabled={!canEdit || saving}
              placeholder="Texto opcional exibido futuramente no rodapé"
            />
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <SettingSwitch
                label="Apenas uso promocional"
                description="Reserva o equipamento para conteúdo promocional."
                checked={form.promotionalOnly}
                disabled={!canEdit || saving}
                onChange={(value) => updateForm("promotionalOnly", value)}
              />
              <SettingSwitch
                label="Exibir notícias"
                description="Autoriza a futura exibição de notícias neste Display."
                checked={form.showNews}
                disabled={!canEdit || saving}
                onChange={(value) => updateForm("showNews", value)}
              />
            </div>
          </Section>

          <Section
            title="Pré-visualização"
            description="Representação da visão de produtos na TV. O preview acompanha as alterações do formulário antes mesmo de salvar."
          >
            <DisplayThemePreview
              theme={form.theme}
              showLogo={form.showLogo}
              footerText={form.footerText}
              verticalLayout={form.verticalLayout}
              promotionalOnly={form.promotionalOnly}
              weatherAvailable={
                display.diagnostics.weather.state === "UPDATED" ||
                display.diagnostics.weather.state === "CACHED"
              }
              locationCityName={
                effectiveCities.find(
                  (city) => String(city.id) === form.locationCityCode,
                )?.name ?? display.configuration.locationCityName
              }
            />
          </Section>
        </div>
      )}

      {activeTab === "playlists" && (
        <Section
          title="Playlists"
          description="Playlists associadas, prioridade de execução e regras de agendamento local."
        >
          <DisplayPlaylistsSection
            canAdd={canAddPlaylists}
            canEdit={canEdit}
            displayId={display.id}
            locationCityName={display.configuration.locationCityName}
            locationState={display.configuration.locationState}
            onRevisions={updateRevisions}
            timeZone={display.configuration.timeZone}
          />
        </Section>
      )}

      {activeTab === "products" && (
        <Section
          title="Listagens de Produtos"
          description="Listagens vinculadas, situação e ordem prevista para exibição futura."
        >
          <DisplayProductListingsSection
            canAdd={canAddProductListings}
            canEdit={canEdit}
            displayId={display.id}
          />
        </Section>
      )}

      {activeTab === "diagnostics" && (
        <Section
          title="Diagnóstico"
          description="Último estado de saúde recebido da televisão. Os dados permanecem disponíveis mesmo quando ela está offline."
        >
          {display.status === "UNLINKED" ? (
            <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50/60 p-5 text-sm text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-200">
              Este Display não possui uma TV vinculada. A telemetria física será
              exibida depois do vínculo.
            </div>
          ) : !display.diagnostics?.telemetryReceivedAt ? (
            <div className="rounded-xl border border-dashed border-neutral-300 p-5 text-sm text-neutral-500 dark:border-neutral-600 dark:text-neutral-400">
              Aguardando o primeiro heartbeat com telemetria deste Display.
            </div>
          ) : (
            <>
              <div className="mb-4 flex flex-col gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-neutral-900/35">
                <Tag
                  className={connectionClassName(
                    display.diagnostics.connectionStatus,
                  )}
                >
                  {connectionLabel(display.diagnostics.connectionStatus)}
                </Tag>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Telemetria recebida em{" "}
                  <span className="font-semibold text-neutral-700 dark:text-neutral-200">
                    {formatDateTime(display.diagnostics.telemetryReceivedAt)}
                  </span>
                </p>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {display.diagnostics.content.status === "PENDING" && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 lg:col-span-2 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
                    <p className="font-semibold">
                      Conteúdo pendente de sincronização
                    </p>
                    <p className="mt-1">
                      A revisão configurada no servidor ainda não corresponde à
                      revisão ACTIVE instalada na TV.
                    </p>
                  </div>
                )}

                <DiagnosticGroup
                  title="Reproduzindo agora"
                  className="lg:col-span-2"
                >
                  <DiagnosticValue
                    label="Estado"
                    value={
                      display.diagnostics.player.products
                        ? "Exibindo produtos"
                        : playerStateLabel(display.diagnostics.player.state)
                    }
                  />
                  {display.diagnostics.player.current ? (
                    <>
                      <DiagnosticValue
                        label="Playlist"
                        value={display.diagnostics.player.current.playlistTitle}
                      />
                      <DiagnosticValue
                        label="Mídia"
                        value={display.diagnostics.player.current.mediaName}
                      />
                      <DiagnosticValue
                        label="Tipo"
                        value={
                          display.diagnostics.player.current.mediaType ===
                          "IMAGE"
                            ? "Imagem"
                            : "Vídeo"
                        }
                      />
                      <DiagnosticValue
                        label="Início da reprodução"
                        value={formatDateTimeInZone(
                          display.diagnostics.player.current.startedAt,
                          display.diagnostics.clock.timeZone,
                        )}
                      />
                    </>
                  ) : display.diagnostics.player.products ? (
                    <>
                      <DiagnosticValue
                        label="Listagem"
                        value={
                          display.diagnostics.player.products.listingDescription
                        }
                      />
                      <DiagnosticValue
                        label="Página"
                        value={`${display.diagnostics.player.products.page} de ${display.diagnostics.player.products.totalPages}`}
                      />
                      <DiagnosticValue
                        label="Produtos visíveis"
                        value={
                          display.diagnostics.player.products.productIds.join(
                            ", ",
                          ) || "-"
                        }
                      />
                      <DiagnosticValue
                        label="Produto em destaque"
                        value={
                          display.diagnostics.player.products
                            .highlightedProductId === null
                            ? "-"
                            : String(
                                display.diagnostics.player.products
                                  .highlightedProductId,
                              )
                        }
                      />
                      <DiagnosticValue
                        label="Início da página"
                        value={formatDateTimeInZone(
                          display.diagnostics.player.products.startedAt,
                          display.diagnostics.clock.timeZone,
                        )}
                      />
                    </>
                  ) : (
                    <p className="text-sm text-neutral-500 sm:col-span-2 dark:text-neutral-400">
                      Nenhuma mídia ou Listagem está em exibição neste
                      heartbeat.
                    </p>
                  )}
                </DiagnosticGroup>

                <DiagnosticGroup title="Dispositivo">
                  <DiagnosticValue
                    label="Fabricante"
                    value={display.diagnostics.device.manufacturer ?? "-"}
                  />
                  <DiagnosticValue
                    label="Modelo"
                    value={display.diagnostics.device.model ?? "-"}
                  />
                  <DiagnosticValue
                    label="Android"
                    value={display.diagnostics.device.androidVersion ?? "-"}
                  />
                </DiagnosticGroup>

                <DiagnosticGroup title="Aplicativo">
                  <DiagnosticValue
                    label="Versão do PDT Display"
                    value={display.diagnostics.application.version ?? "-"}
                  />
                  <DiagnosticValue
                    label="VersionCode / build"
                    value={display.diagnostics.application.build ?? "-"}
                  />
                  <DiagnosticValue
                    label="Última versão disponível"
                    value={
                      display.diagnostics.application.updater.availableVersion
                        ? `${display.diagnostics.application.updater.availableVersion} · build ${display.diagnostics.application.updater.availableBuild ?? "-"}`
                        : "-"
                    }
                  />
                  <DiagnosticValue
                    label="Estado da atualização"
                    value={
                      {
                        IDLE: "Atualizado / inativo",
                        AVAILABLE: "Disponível",
                        DOWNLOADING: "Baixando",
                        READY: "Pronta para instalar",
                        ERROR: "Erro",
                      }[display.diagnostics.application.updater.state]
                    }
                  />
                  {display.diagnostics.application.updater.lastError ? (
                    <p className="text-sm text-red-600 sm:col-span-2 dark:text-red-300">
                      {display.diagnostics.application.updater.lastError}
                    </p>
                  ) : null}
                </DiagnosticGroup>

                <DiagnosticGroup
                  title="Armazenamento"
                  className="lg:col-span-2"
                >
                  <div className="sm:col-span-2">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <Tag
                        className={storageHealthClassName(
                          display.diagnostics.storage.health,
                        )}
                      >
                        {storageHealthLabel(display.diagnostics.storage.health)}
                      </Tag>
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                        {formatPercentage(
                          display.diagnostics.storage.freePercentage,
                        )}{" "}
                        livre ·{" "}
                        {formatPercentage(
                          display.diagnostics.storage.usedPercentage,
                        )}{" "}
                        utilizado
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700">
                      <div
                        className={`h-full rounded-full ${
                          display.diagnostics.storage.health === "CRITICAL"
                            ? "bg-red-500"
                            : display.diagnostics.storage.health === "ATTENTION"
                              ? "bg-amber-500"
                              : "bg-pilar-green"
                        }`}
                        style={{
                          width: `${display.diagnostics.storage.usedPercentage ?? 0}%`,
                        }}
                      />
                    </div>
                  </div>
                  <DiagnosticValue
                    label="Total"
                    value={formatBytes(display.diagnostics.storage.totalBytes)}
                  />
                  <DiagnosticValue
                    label="Utilizado no dispositivo"
                    value={formatBytes(display.diagnostics.storage.usedBytes)}
                  />
                  <DiagnosticValue
                    label="Livre"
                    value={formatBytes(
                      display.diagnostics.storage.availableBytes,
                    )}
                  />
                  <DiagnosticValue
                    label="PDT Display"
                    value={formatBytes(display.diagnostics.storage.appBytes)}
                  />
                  <DiagnosticValue
                    label="Imagens"
                    value={formatBytes(display.diagnostics.storage.imagesBytes)}
                  />
                  <DiagnosticValue
                    label="Vídeos"
                    value={formatBytes(display.diagnostics.storage.videosBytes)}
                  />
                  <DiagnosticValue
                    label="Temporários / downloads"
                    value={formatBytes(
                      display.diagnostics.storage.temporaryBytes,
                    )}
                  />
                </DiagnosticGroup>

                <DiagnosticGroup title="Memória">
                  <DiagnosticValue
                    label="RAM total"
                    value={formatBytes(display.diagnostics.memory.totalBytes)}
                  />
                  <DiagnosticValue
                    label="RAM disponível"
                    value={formatBytes(
                      display.diagnostics.memory.availableBytes,
                    )}
                  />
                  <DiagnosticValue
                    label="Low memory"
                    value={
                      display.diagnostics.memory.lowMemory === null
                        ? "-"
                        : display.diagnostics.memory.lowMemory
                          ? "Detectada"
                          : "Não detectada"
                    }
                  />
                </DiagnosticGroup>

                <DiagnosticGroup title="Tela">
                  <DiagnosticValue
                    label="Largura"
                    value={
                      display.diagnostics.screen.widthPixels === null
                        ? "-"
                        : `${display.diagnostics.screen.widthPixels} px`
                    }
                  />
                  <DiagnosticValue
                    label="Altura"
                    value={
                      display.diagnostics.screen.heightPixels === null
                        ? "-"
                        : `${display.diagnostics.screen.heightPixels} px`
                    }
                  />
                  <DiagnosticValue
                    label="Resolução"
                    value={display.diagnostics.screen.resolution ?? "-"}
                  />
                  <DiagnosticValue
                    label="Orientação"
                    value={orientationLabel(
                      display.diagnostics.screen.orientation,
                    )}
                  />
                </DiagnosticGroup>

                <DiagnosticGroup title="Conteúdo" className="lg:col-span-2">
                  <DiagnosticValue
                    label="Revisão configurada"
                    value={String(
                      display.diagnostics.content.configuredRevision,
                    )}
                  />
                  <DiagnosticValue
                    label="Revisão ACTIVE instalada"
                    value={
                      display.diagnostics.content.activeRevision === null
                        ? "-"
                        : String(display.diagnostics.content.activeRevision)
                    }
                  />
                  <DiagnosticValue
                    label="Estado"
                    value={
                      display.diagnostics.content.status === "SYNCHRONIZED"
                        ? "Sincronizado"
                        : "Desatualizado"
                    }
                  />
                  <DiagnosticValue
                    label="Playlists vinculadas"
                    value={
                      display.diagnostics.content.associatedPlaylistCount ===
                      null
                        ? "-"
                        : String(
                            display.diagnostics.content.associatedPlaylistCount,
                          )
                    }
                  />
                  <DiagnosticValue
                    label="Playlists armazenadas"
                    value={
                      display.diagnostics.content.localPlaylistCount === null
                        ? "-"
                        : String(display.diagnostics.content.localPlaylistCount)
                    }
                  />
                  <DiagnosticValue
                    label="Playlists ativas agora"
                    value={String(
                      display.diagnostics.content.activePlaylistIds.length,
                    )}
                  />
                  <DiagnosticValue
                    label="Próxima mudança prevista"
                    value={formatDateTime(
                      display.diagnostics.content.nextScheduleChangeAt,
                    )}
                  />
                  <DiagnosticValue
                    label="Última sincronização de conteúdo"
                    value={formatDateTime(
                      display.diagnostics.content.lastSuccessfulSyncAt,
                    )}
                  />
                  <DiagnosticValue
                    label="Imagens locais"
                    value={
                      display.diagnostics.localMedia.imageCount === null
                        ? "-"
                        : String(display.diagnostics.localMedia.imageCount)
                    }
                  />
                  <DiagnosticValue
                    label="Vídeos locais"
                    value={
                      display.diagnostics.localMedia.videoCount === null
                        ? "-"
                        : String(display.diagnostics.localMedia.videoCount)
                    }
                  />
                  <DiagnosticValue
                    label="Mídias locais"
                    value={formatBytes(
                      display.diagnostics.localMedia.totalBytes,
                    )}
                  />
                </DiagnosticGroup>

                <DiagnosticGroup title="Produtos" className="lg:col-span-2">
                  <DiagnosticValue
                    label="Revisão no servidor"
                    value={
                      display.diagnostics.products.configuredRevision ?? "-"
                    }
                  />
                  <DiagnosticValue
                    label="Revisão ACTIVE local"
                    value={display.diagnostics.products.activeRevision ?? "-"}
                  />
                  <DiagnosticValue
                    label="Estado"
                    value={
                      display.diagnostics.products.status === "SYNCHRONIZED"
                        ? "Atualizado"
                        : display.diagnostics.products.status === "ERROR"
                          ? "Com erro"
                          : "Pendente"
                    }
                  />
                  <DiagnosticValue
                    label="Listagens armazenadas"
                    value={
                      display.diagnostics.products.storedListingCount === null
                        ? "-"
                        : String(
                            display.diagnostics.products.storedListingCount,
                          )
                    }
                  />
                  <DiagnosticValue
                    label="Produtos armazenados"
                    value={
                      display.diagnostics.products.productCount === null
                        ? "-"
                        : String(display.diagnostics.products.productCount)
                    }
                  />
                  <DiagnosticValue
                    label="Imagens de produtos"
                    value={
                      display.diagnostics.products.imageCount === null
                        ? "-"
                        : `${display.diagnostics.products.imageCount} (${formatBytes(
                            display.diagnostics.products.imageBytes,
                          )})`
                    }
                  />
                  <DiagnosticValue
                    label="Downloads pendentes"
                    value={
                      display.diagnostics.products.pendingImageDownloads ===
                      null
                        ? "-"
                        : `${display.diagnostics.products.pendingImageDownloads} (${formatBytes(
                            display.diagnostics.products.pendingImageBytes,
                          )})`
                    }
                  />
                  <DiagnosticValue
                    label="Última sincronização"
                    value={formatDateTime(
                      display.diagnostics.products.lastSuccessfulSyncAt,
                    )}
                  />
                  {display.diagnostics.products.lastError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:col-span-2 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                      <p className="font-semibold">Último erro de produtos</p>
                      <p className="mt-1">
                        {display.diagnostics.products.lastError.message}
                      </p>
                    </div>
                  )}
                </DiagnosticGroup>

                <DiagnosticGroup title="Downloads">
                  <DiagnosticValue
                    label="Pendentes"
                    value={
                      display.diagnostics.downloads.pendingCount === null
                        ? "-"
                        : String(display.diagnostics.downloads.pendingCount)
                    }
                  />
                  <DiagnosticValue
                    label="Bytes pendentes"
                    value={formatBytes(
                      display.diagnostics.downloads.pendingBytes,
                    )}
                  />
                  {(display.diagnostics.downloads.storageError ||
                    display.diagnostics.downloads.lastError) && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:col-span-2 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                      <p className="font-semibold">
                        {display.diagnostics.downloads.insufficientStorage
                          ? "Armazenamento insuficiente"
                          : "Último erro de download"}
                      </p>
                      <p className="mt-1">
                        {display.diagnostics.downloads.storageError ??
                          display.diagnostics.downloads.lastError?.message}
                      </p>
                    </div>
                  )}
                </DiagnosticGroup>

                <DiagnosticGroup title="Horário">
                  <DiagnosticValue
                    label="Timezone"
                    value={display.diagnostics.clock.timeZone ?? "-"}
                  />
                  <DiagnosticValue
                    label="Horário observado"
                    value={formatDateTimeInZone(
                      display.diagnostics.clock.observedAt,
                      display.diagnostics.clock.timeZone,
                    )}
                  />
                  <DiagnosticValue
                    label="Diferença para o servidor"
                    value={
                      display.diagnostics.clock.serverOffsetMs === null
                        ? "-"
                        : `${Math.round(
                            display.diagnostics.clock.serverOffsetMs / 1000,
                          )} s`
                    }
                  />
                  {display.diagnostics.clock.significantDifference && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-800 sm:col-span-2 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
                      O relógio da TV apresenta diferença significativa para o
                      servidor.
                    </div>
                  )}
                </DiagnosticGroup>

                <DiagnosticGroup title="Clima">
                  <DiagnosticValue
                    label="Estado"
                    value={weatherStateLabel(display.diagnostics.weather.state)}
                  />
                  <DiagnosticValue
                    label="Localização utilizada"
                    value={display.diagnostics.weather.location ?? "-"}
                  />
                  <DiagnosticValue
                    label="Última atualização bem-sucedida"
                    value={formatDateTime(
                      display.diagnostics.weather.lastSuccessfulAt,
                    )}
                  />
                  <DiagnosticValue
                    label="Idade do clima armazenado"
                    value={formatAge(display.diagnostics.weather.ageSeconds)}
                  />
                </DiagnosticGroup>

                <DiagnosticGroup
                  title="Sincronização"
                  className="lg:col-span-2"
                >
                  <DiagnosticValue
                    label="Último heartbeat"
                    value={formatDateTime(
                      display.diagnostics.synchronization.lastHeartbeatAt,
                    )}
                  />
                  <DiagnosticValue
                    label="Última configuração sincronizada"
                    value={formatDateTime(
                      display.diagnostics.synchronization
                        .lastConfigurationSyncAt,
                    )}
                  />
                  <DiagnosticValue
                    label="Telemetria recebida"
                    value={formatDateTime(
                      display.diagnostics.synchronization.telemetryReceivedAt,
                    )}
                  />
                  <DiagnosticValue
                    label="Status calculado pela API"
                    value={connectionLabel(
                      display.diagnostics.connectionStatus,
                    )}
                  />
                  {display.diagnostics.lastError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:col-span-2 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                      <p className="font-semibold">
                        Último erro: {display.diagnostics.lastError.code}
                      </p>
                      <p className="mt-1">
                        {display.diagnostics.lastError.message}
                      </p>
                      <p className="mt-1 text-xs opacity-80">
                        {formatDateTime(
                          display.diagnostics.lastError.occurredAt,
                        )}
                      </p>
                    </div>
                  )}
                </DiagnosticGroup>
              </div>
            </>
          )}
        </Section>
      )}

      {activeTab === "general" && (
        <Section
          title="Vínculo e ações do Display"
          description="Vincular ou desvincular afeta somente a televisão física. Excluir remove o Display lógico."
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                {display.status === "LINKED" ? "Desvincular TV" : "Vincular TV"}
              </p>
              <p className="mt-1 max-w-3xl text-sm text-neutral-500 dark:text-neutral-400">
                {display.status === "LINKED"
                  ? "Invalida o token do aparelho atual, preservando integralmente nome, loja, tema, playlists, produtos e demais configurações."
                  : "Informe o código temporário exibido em uma TV para que ela passe a executar esta configuração."}
              </p>
            </div>
            {display.status === "LINKED" && canEdit ? (
              <button
                type="button"
                onClick={() => setUnlinkOpen(true)}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 font-semibold text-white transition hover:bg-red-500"
              >
                <TvOffIcon fontSize="small" />
                Desvincular TV
              </button>
            ) : display.status === "UNLINKED" && canLink ? (
              <button
                type="button"
                onClick={() => setPairingOpen(true)}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-pilar-green px-4 py-2 font-semibold text-white transition hover:brightness-110"
              >
                <AddLinkIcon fontSize="small" />
                Vincular TV
              </button>
            ) : (
              <Tag className={statusClassName(display.status)}>
                {display.status === "LINKED"
                  ? "Sem permissão para desvincular"
                  : "Sem permissão para vincular"}
              </Tag>
            )}
          </div>
          <div className="mt-5 flex flex-col gap-4 border-t border-red-200 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-red-500/30">
            <div>
              <p className="font-semibold text-red-800 dark:text-red-200">
                Excluir Display
              </p>
              <p className="mt-1 max-w-3xl text-sm text-neutral-500 dark:text-neutral-400">
                Exclui definitivamente o cadastro, configurações e vínculos
                deste Display e invalida uma eventual TV. Playlists, mídias e
                Listagens de Produtos compartilhadas serão preservadas.
              </p>
            </div>
            {canEdit ? (
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-red-600 px-4 py-2 font-semibold text-red-700 transition hover:bg-red-50 dark:border-red-400 dark:text-red-300 dark:hover:bg-red-500/10"
              >
                <DeleteForeverIcon fontSize="small" />
                Excluir Display
              </button>
            ) : (
              <Tag className="border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                Sem permissão para excluir
              </Tag>
            )}
          </div>
        </Section>
      )}

      <ConfirmModal
        open={unlinkOpen}
        title="Desvincular TV"
        message={`Tem certeza de que deseja desvincular “${display.name || "Display sem nome"}”?\n\nA credencial instalada nessa televisão será invalidada imediatamente.`}
        confirmLabel={unlinking ? "Desvinculando..." : "Desvincular TV"}
        confirmTone="danger"
        loading={unlinking}
        onCancel={() => setUnlinkOpen(false)}
        onConfirm={() => void unlink()}
      />
      <DisplayPairingModal
        open={pairingOpen}
        token={token}
        display={display}
        onClose={() => setPairingOpen(false)}
        onLinked={() => {
          setPairingOpen(false);
          void displaysApi
            .get(token, display.id)
            .then((updated) => {
              setDisplay(updated);
              setForm(formFromDisplay(updated));
            })
            .catch((cause) => {
              toast.error(
                cause instanceof Error
                  ? cause.message
                  : "A TV foi vinculada, mas não foi possível atualizar a tela.",
              );
            });
        }}
      />
      <ConfirmModal
        open={deleteOpen}
        title="Excluir Display"
        message={`Excluir definitivamente “${display.name || "Display sem nome"}”?\n\nEsta ação excluirá definitivamente o Display e não poderá ser desfeita. Playlists de Mídia, arquivos e Listagens de Produtos compartilhadas não serão excluídos.`}
        cancelLabel="Cancelar"
        confirmLabel={deleting ? "Excluindo..." : "Excluir definitivamente"}
        confirmTone="danger"
        loading={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void deleteDisplay()}
      />
    </form>
  );

  return (
    <Layout title="Configuração do Display">
      {userId === 0 ? (
        content
      ) : (
        <PermissionGate required={VIEW_PERMISSION}>{content}</PermissionGate>
      )}
    </Layout>
  );
}
