# Componentes: web

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [InfoHint](#infohint)
- [Layout](#layout)
- [GlobalMenuSearch](#globalmenusearch)
- [PermissionGate](#permissiongate)
- [Sidebar](#sidebar)
- [SidebarButton](#sidebarbutton)
- [SidebarItem](#sidebaritem)
- [Tag](#tag)
- [ThemeProviderWrapper](#themeproviderwrapper)
- [ThemeSwitch](#themeswitch)
- [GridForm](#gridform)
- [IconButton, ConfirmDialog, EmptyState](#iconbutton)
- [ConstCenterMultiSelect](#constcentermultiselect)
- [DateRange](#daterange)
- [DefaultButton](#defaultbutton)
- [DefaultCheckbox](#defaultcheckbox)
- [DefaultInput](#defaultinput)
- [DefaultSelect](#defaultselect)
- [DefaultTextarea](#defaulttextarea)
- [MonthYear](#monthyear)
- [MultiSelect](#multiselect)
- [SingleDate](#singledate)
- [StoreMultiSelect](#storemultiselect)
- [StoreSelect](#storeselect)
- [TimezoneSelect](#timezoneselect)
- [ContentLoader](#contentloader)
- [FullscreenLoader](#fullscreenloader)
- [CodeDescriptionLookup](#codedescriptionlookup)
- [LookupSearchModal](#lookupsearchmodal)
- [RemoteCodeDescriptionLookup](#remotecodedescriptionlookup)
- [ChangePasswordModal](#changepasswordmodal)
- [ConfirmModal](#confirmmodal)
- [NotificationDetailsModal](#notificationdetailsmodal)
- [ScreenPermissionsModal](#screenpermissionsmodal)
- [WorkspaceDialog](#workspacedialog)
- [ColumnMultiSelectFilter](#columnmultiselectfilter)
- [ExportButtons](#exportbuttons)
- [PaginationBar](#paginationbar)
- [SimpleTable](#simpletable)
- [TableCard](#tablecard)
- [TableColumnFilterButton](#tablecolumnfilterbutton)
- [ExportToExcelButton](#exporttoexcelbutton)

## InfoHint

Ajuda contextual curta junto a um campo ou título.

[Fonte](../../../apps/web/src/components/InfoHint.tsx) · Exports: `InfoHint` · Responsável: **Web** · Escopo: **shared**.

Use para explicar critérios sem substituir o rótulo principal.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type InfoHintPlacement =
  | "bottom-start"
  | "bottom-end"
  | "top-start"
  | "top-end";

type InfoHintProps = {
  content: ReactNode;
  title?: ReactNode;
  placement?: InfoHintPlacement;
  ariaLabel?: string;
  className?: string;
  iconClassName?: string;
  panelClassName?: string;
};

InfoHint({
  content,
  title,
  placement = "bottom-start",
  ariaLabel = "Abrir informacoes",
  className,
  iconClassName,
  panelClassName,
}: InfoHintProps)
```

## Layout

Composição autenticada de navegação e área de conteúdo.

[Fonte](../../../apps/web/src/components/Layout.tsx) · Exports: `Layout` · Responsável: **Web** · Escopo: **application**.

Monte na árvore de rotas existente; depende de sessão, notificações e roteamento.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
interface LayoutProps {
  children: ReactNode;
  title?: string;
}

Layout({ children, title = 'Pagina' }: LayoutProps)
```

## GlobalMenuSearch

Busca das entradas de navegação disponíveis ao usuário.

[Fonte](../../../apps/web/src/components/MenuSearch/GlobalMenuSearch.tsx) · Exports: `GlobalMenuSearch` · Responsável: **Web** · Escopo: **application**.

Reuse o catálogo autorizado de rotas; a busca não concede acesso à API.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
GlobalMenuSearch()
```

## PermissionGate

Condiciona conteúdo à permissão do usuário.

[Fonte](../../../apps/web/src/components/PermissionGate.tsx) · Exports: `PermissionGate` · Responsável: **Web** · Escopo: **shared**.

Use para visibilidade da interface; mantenha a autorização efetiva no backend.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type PermissionGrant = { code: string; global: boolean; stores: number[] }

type PermissionBag = Array<string | PermissionGrant>

interface PermissionGateProps {
  required: string | string[]
  /** Opcional: validação por loja — se informado, aceita global=true OU presence na stores[] */
  storeId?: number
  children: React.ReactNode
}

PermissionGate({ required, storeId, children }: PermissionGateProps)
```

## Sidebar

Navegação lateral da aplicação com grupos e estado de abertura.

[Fonte](../../../apps/web/src/components/Sidebar/Sidebar.tsx) · Exports: `Sidebar` · Responsável: **Web** · Escopo: **application**.

Mantenha ligada à estrutura de rotas e tema existentes.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
interface SidebarProps {
  isOpen: boolean;
  toggleMenu: () => void;
}

Sidebar({ isOpen, toggleMenu }: SidebarProps)
```

## SidebarButton

Botão visual da navegação lateral.

[Fonte](../../../apps/web/src/components/Sidebar/SidebarButton.tsx) · Exports: `SidebarButton` · Responsável: **Web** · Escopo: **application**.

Componente interno do Sidebar; não usar como botão genérico de formulário.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
interface SidebarButtonProps {
  icon: ReactNode;
  label: string;
  isOpen: boolean;
  onClick?: () => void;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
  active?: boolean;
  expandable?: boolean;
}

SidebarButton({
  icon,
  label,
  isOpen,
  onClick,
  title,
  className = '',
  style,
  active = false,
  expandable = false,
}: SidebarButtonProps)
```

## SidebarItem

Item recursivo da navegação, com indicação da rota ativa.

[Fonte](../../../apps/web/src/components/Sidebar/SidebarItem.tsx) · Exports: `SidebarItem` · Responsável: **Web** · Escopo: **application**.

Preserve recursão, navegação por React Router e comportamento recolhido.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
interface Props {
  item: ProtectedRoute;
  isOpen: boolean;
  level?: number;
  onRequestOpen?: () => void; // <- novo: pedir para abrir o sidebar
}
```

## Tag

Marcador visual compacto.

[Fonte](../../../apps/web/src/components/Tag.tsx) · Exports: `Tag` · Responsável: **Web** · Escopo: **shared**.

Use para classificação de informação; inclua texto compreensível além da cor.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = { children: React.ReactNode; title?: string } & React.HTMLAttributes<HTMLSpanElement>;

Tag({ children, title, className = '', ...rest }: Props)
```

## ThemeProviderWrapper

Provedor de tema Material UI integrado à aplicação.

[Fonte](../../../apps/web/src/components/ThemeProviderWrapper.tsx) · Exports: `ThemeProviderWrapper` · Responsável: **Web** · Escopo: **application**.

Monte no bootstrap existente; não crie tema paralelo nas features.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
ThemeProviderWrapper({ children }: { children: React.ReactNode })
```

## ThemeSwitch

Controle de alternância do tema.

[Fonte](../../../apps/web/src/components/ThemeSwitch.tsx) · Exports: `ThemeSwitch` · Responsável: **Web** · Escopo: **application**.

Reuse o provedor e a persistência existentes.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
ThemeSwitch()
```

## GridForm

Composição de CRUD com lista, formulário, ações e exportação.

[Fonte](../../../apps/web/src/components/crud/GridForm.tsx) · Exports: `GridForm` · Responsável: **Web** · Escopo: **shared**.

Use nos cadastros com fetchAll/createItem/updateItem/deleteItem estáveis; o componente também filtra localmente os registros por JSON. Passe o ID no onSubmit de edição e mantenha autorização na API. Consulte docs/components/grid-form.md.

Acessibilidade: Tabela nomeada, instrução de teclado e linhas com foco visível e aria-selected. Enter/Espaço da linha preservam eventos dos descendentes e gates. Formulário e grade têm regiões nomeadas fora da ordem de Tab: fallback ao abrir e ao voltar por cancelar/gravar, preservando foco externo. Tab segue os controles nativos. A confirmação MUI tem título/descrição, foco inicial em Cancelar e ciclo de Tab; exclusão/recarga anuncia busy/status e bloqueia fechamento. Avaliar foco após exclusão/perda do gate e leitor de tela no consumidor.

Estados a verificar: Carga inicial, falha com Tentar novamente, busca e lista vazia. Criação/edição com envio pendente e erro preservando o formulário; submitting e maySubmit são aplicados pelo renderForm. Abertura solicitada de formulário usa a região nomeada como foco de fallback, preservando autofocus ou novo foco definido pelo consumidor. initialMode=form não dispara esse fallback. Cancelar ou voltar após gravação/recarga usa a região nomeada da grade como foco de fallback se o foco estava no formulário ou body. Foco externo escolhido pelo usuário/consumidor prevalece; falha de gravação mantém o formulário. Clique ou Espaço selecionam a linha; duplo clique ou Enter abrem edição quando permitida. Tab percorre linhas e controles da página renderizada; foco não muda sozinho a seleção. Exclusão fixa o alvo, revalida o gate e bloqueia repetição/fechamento até callback e recarga concluírem; falha permite retry explícito.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type Id = string | number;

export type Column<T> = {
  key: keyof T | string;
  header: string;
  width?: string;
  render?: (row: T, index: number) => React.ReactNode;
  align?: "left" | "center" | "right";
  thClassName?: string;
  tdClassName?: string;
  overflow?: "ellipsis" | "wrap";
  sortable?: boolean;
  sortAccessor?: (row: T) => unknown;
  sortCompare?: (a: unknown, b: unknown, dir: SortDirection) => number;
};

export type SortDirection = "asc" | "desc";

export type SortState = { key: string; direction: SortDirection };

export type FetchParams = { search?: string };

type RowAction<T> = {
  key: string;
  label: string;
  disabled?: boolean;
  allowWithoutSelection?: boolean;
  onClick: (row: T) => void | Promise<void>;
};

export type GridFormProps<T, TCreate, TUpdate> = {
  title: string;
  idOf: (row: T) => Id;
  columns: Column<T>[];
  fetchAll: (params: FetchParams) => Promise<T[]>;
  createItem: (data: TCreate) => Promise<void>;
  updateItem: (id: Id, data: TUpdate) => Promise<void>;
  deleteItem: (id: Id) => Promise<void>;
  renderForm: (args: {
    initial?: Partial<T>;
    onCancel: () => void;
    onSubmit: (payload: TCreate | TUpdate, id?: Id) => Promise<void>;
    submitting: boolean;
    isEdit: boolean;
    maySubmit: boolean;
  }) => React.ReactNode;
  searchPlaceholder?: string;
  initialMode?: "grid" | "form";
  exportFileName?: string;
  exportTitle?: string;
  canCreate?: boolean;
  canEdit?: boolean | ((row: T | undefined) => boolean);
  canDelete?: boolean | ((row: T | undefined) => boolean);
  /** NOVO: ações de linha exibidas no botão “Ações”. Retorne vazio para ocultar o botão. */
  actionsForRow?: (row?: T) => RowAction<T>[];
  defaultSort?: SortState | null;
};

GridForm<T, TCreate = any, TUpdate = any>({
  title,
  idOf,
  columns,
  fetchAll,
  createItem,
  updateItem,
  deleteItem,
  renderForm,
  searchPlaceholder = "Buscar...",
  initialMode = "grid",
  exportFileName,
  exportTitle,
  canCreate,
  canEdit,
  canDelete,
  actionsForRow,
  defaultSort = null,
}: GridFormProps<T, TCreate, TUpdate>)
```

### CRUD sintético com carga, falhas, envio e gates por linha

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/grid-form.example.tsx) · Export: `GridFormExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useCallback, useRef, useState } from "react";
import { GridForm, type GridFormProps, type Id } from "../../src/components/crud/GridForm";
import DefaultButton from "../../src/components/inputs/DefaultButton";
import DefaultInput from "../../src/components/inputs/DefaultInput";

type Record = { id: number; description: string; locked: boolean };
type Payload = Pick<Record, "description">;
type FormArgs = Parameters<GridFormProps<Record, Payload, Payload>["renderForm"]>[0];
type Pending = { resolve: () => void; reject: () => void };
const columns: GridFormProps<Record, Payload, Payload>["columns"] = [
  { key: "description", header: "Descrição do cadastro", sortable: true },
];
const idOf = (row: Record) => row.id;

function RecordForm({ initial, onCancel, onSubmit, submitting, maySubmit }: FormArgs) {
  const [description, setDescription] = useState(initial?.description ?? "");
  return (
    <form onSubmit={event => {
      event.preventDefault();
      void onSubmit({ description }, initial?.id);
    }} className="space-y-3">
      <DefaultInput label="Descrição do cadastro sintético" aria-label="Descrição do cadastro sintético"
        value={description} onChange={event => setDescription(event.target.value)}
        required disabled={submitting || !maySubmit} />
      <DefaultButton type="submit" disabled={submitting || !maySubmit}>Salvar cadastro sintético</DefaultButton>
      <DefaultButton type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Cancelar cadastro</DefaultButton>
    </form>
  );
}

export function GridFormExample() {
  const records = useRef<Record[]>([
    { id: 1, description: "Beta sintético", locked: false },
    { id: 2, description: "Alfa sintético", locked: false },
    { id: 3, description: "Protegido sintético", locked: true },
  ]);
  const nextId = useRef(4);
  const firstRead = useRef(true);
  const pendingRead = useRef<Pending | null>(null);
  const pendingWrite = useRef<Pending | null>(null);
  const rejectDelete = useRef(false);
  const [reading, setReading] = useState(false);
  const [writing, setWriting] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [commits, setCommits] = useState(0);
  const [deleteFailure, setDeleteFailure] = useState(false);

  // Only this demonstration owns the in-memory data and completion controls.
  // Stable callbacks prevent a render from restarting GridForm's debounced load.
  const fetchAll = useCallback(async ({ search }: { search?: string }) => {
    setSearch(search ?? "");
    if (firstRead.current) {
      firstRead.current = false;
      await new Promise<void>((resolve, reject) => {
        pendingRead.current = { resolve, reject: () => reject(new Error("Consulta sintética recusada")) };
        setReading(true);
      });
    }
    // GridForm also filters these rows locally; callbacks may apply domain filters.
    return [...records.current];
  }, []);
  const awaitWrite = useCallback(async () => {
    setAttempts(count => count + 1);
    await new Promise<void>((resolve, reject) => {
      pendingWrite.current = { resolve, reject: () => reject(new Error("Gravação sintética recusada")) };
      setWriting(true);
    });
  }, []);
  const createItem = useCallback(async ({ description }: Payload) => {
    await awaitWrite();
    records.current = [...records.current, { id: nextId.current++, description, locked: false }];
    setCommits(count => count + 1);
  }, [awaitWrite]);
  const updateItem = useCallback(async (id: Id, { description }: Payload) => {
    await awaitWrite();
    records.current = records.current.map(row => row.id === id ? { ...row, description } : row);
    setCommits(count => count + 1);
  }, [awaitWrite]);
  const deleteItem = useCallback(async (id: Id) => {
    setAttempts(count => count + 1);
    if (rejectDelete.current) {
      rejectDelete.current = false;
      setDeleteFailure(false);
      throw new Error("Exclusão sintética recusada");
    }
    records.current = records.current.filter(row => row.id !== id);
    setCommits(count => count + 1);
  }, []);
  const finishRead = (failed: boolean) => {
    const pending = pendingRead.current;
    pendingRead.current = null;
    setReading(false);
    if (failed) pending?.reject(); else pending?.resolve();
  };
  const finishWrite = (failed: boolean) => {
    const pending = pendingWrite.current;
    pendingWrite.current = null;
    setWriting(false);
    if (failed) pending?.reject(); else pending?.resolve();
  };

  return (
    <section className="space-y-3">
      <fieldset className="flex flex-wrap gap-3 rounded border p-3">
        <legend>Controles da demonstração</legend>
        <p className="w-full">Libere a primeira consulta e cada gravação de formulário. A exclusão usa a confirmação do componente.</p>
        <button type="button" disabled={!reading} onClick={() => finishRead(false)}>Concluir consulta sintética</button>
        <button type="button" disabled={!reading} onClick={() => finishRead(true)}>Falhar consulta sintética</button>
        <button type="button" disabled={!writing} onClick={() => finishWrite(false)}>Concluir gravação sintética</button>
        <button type="button" disabled={!writing} onClick={() => finishWrite(true)}>Falhar gravação sintética</button>
        <button type="button" onClick={() => { rejectDelete.current = true; setDeleteFailure(true); }}>Recusar próxima exclusão</button>
        <label><input type="checkbox" checked={readOnly} onChange={event => setReadOnly(event.target.checked)} />Somente leitura sintética</label>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <output aria-label="Consulta solicitada">{search || "Sem filtro"}</output>
        <output aria-label="Tentativas do cadastro">{attempts}</output>
        <output aria-label="Efeitos do cadastro">{commits}</output>
        <output aria-label="Próxima exclusão">{deleteFailure ? "Recusada" : "Permitida"}</output>
      </div>
      <div className="h-[620px] min-h-0">
        <GridForm<Record, Payload, Payload> title="Cadastro sintético" idOf={idOf} columns={columns}
          fetchAll={fetchAll} createItem={createItem} updateItem={updateItem} deleteItem={deleteItem}
          canCreate={!readOnly} canEdit={row => !readOnly && !row?.locked} canDelete={row => !readOnly && !row?.locked}
          renderForm={args => <RecordForm key={args.initial?.id ?? "new"} {...args} />} />
      </div>
    </section>
  );
}
```

## IconButton

IconButton, ConfirmDialog e EmptyState usados no GridForm.

[Fonte](../../../apps/web/src/components/crud/primitives.tsx) · Exports: `IconButton`, `ConfirmDialog`, `EmptyState` · Responsável: **Web** · Escopo: **shared**.

Reaproveite IconButton, EmptyState e ConfirmDialog nos CRUDs existentes. ConfirmDialog recebe os callbacks e busy opcional (false por padrão); o consumidor coordena a Promise e o estado pendente. Consulte docs/components/grid-form.md.

Acessibilidade: IconButton usa title como aria-label. ConfirmDialog usa Dialog MUI com título/descrição, foco inicial em Cancelar e contenção de Tab. Busy é informado no diálogo e em role=status. A restauração depende de uma origem focalizável; a prova não certifica conformidade completa.

Estados a verificar: IconButton: variantes, tipo de botão, nome pelo title, disabled e autoFocus nativo opcional. EmptyState: título, descrição e ação opcional fornecidos pelo consumidor. ConfirmDialog: fechado, confirmação e cancelamento por botão/Escape/backdrop. busy=true informa Processando e bloqueia ações e fechamento; não inicia ou repete operações.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
IconButton({
  children,
  onClick,
  title,
  variant = "default",
  disabled,
  autoFocus,
  type = "button",
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  title?: string;
  variant?: "green" | "default" | "primary" | "danger";
  disabled?: boolean;
  autoFocus?: boolean;
  type?: "button" | "submit";
  className?: string;
})

ConfirmDialog({
  open,
  title = "Confirmar ação",
  message,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  onConfirm,
  onCancel,
  busy = false,
}: {
  open: boolean;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
})

EmptyState({
  title = "Nada por aqui",
  description = "Tente ajustar a busca ou incluir um novo registro.",
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
})
```

## ConstCenterMultiSelect

Seleção múltipla de centros de custo.

[Fonte](../../../apps/web/src/components/inputs/CostCenterMultiSelect.tsx) · Exports: `ConstCenterMultiSelect` · Responsável: **Web** · Escopo: **shared**.

O export público atual se chama ConstCenterMultiSelect; preserve a grafia ao importar.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type CostCenter = {
  id: number;
  description: string;
  activeStatus: boolean;
};

type Props = {
  /** IDs selecionados (números ou strings) */
  value: Array<number | string>;
  /** Callback de alteração */
  onChange: (ids: Array<number | string>) => void;
  /** Placeholder do botão */
  placeholder?: string;
  /** Se true, auto-seleciona a única centro custo disponível */
  autoSelectIfSingle?: boolean;

  /** Select all on load */
  autoSelectAll?: boolean

  /** Filtrar somente centro custo ativos */
  onlyActive?: boolean;
  /** Inclui a opção sintética usada pelos relatórios para registros sem centro de custo */
  includeNoCostCenterOption?: boolean;
  className?: string;

  /** ---- URL Sync (opcional) ---- */
  /** Habilita/desabilita sincronização com a URL */
  syncUrl?: boolean;
  /** Nome do parâmetro para escrever (ex.: "storeIds") */
  urlParamKey?: string;
  /** Chaves legadas aceitas para leitura inicial (ex.: ["centrocusto"]) */
  legacyUrlKeys?: string[];
  /** Usa replace ao atualizar a URL (true = não polui histórico) */
  replaceHistory?: boolean;
};

ConstCenterMultiSelect({
  value,
  onChange,
  placeholder = 'Selecione os centro custos...',
  autoSelectIfSingle = true,
  autoSelectAll = false,
  onlyActive = false,
  includeNoCostCenterOption = false,
  className,

  // URL sync (opcional)
  syncUrl = true,
  urlParamKey = 'costCenterIds',
  legacyUrlKeys = ['centrocustos'],
  replaceHistory = true,
}: Props)
```

## DateRange

Intervalo controlado de datas com integração opcional à URL.

[Fonte](../../../apps/web/src/components/inputs/DateRange.tsx) · Exports: `DateRange` · Responsável: **Web** · Escopo: **shared**.

Use as strings de data do contrato; revise chaves de URL e evite mudanças involuntárias do filtro.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type DateYMD = string;

type Props = {
  start: DateYMD;
  end: DateYMD;
  onChange: (next: { start: DateYMD; end: DateYMD }) => void;

  startLabel?: string;
  endLabel?: string;

  /** Se true, quando start > end o componente inverte automaticamente. */
  autoOrder?: boolean;

  className?: string;
  inputClassName?: string;

  required?: boolean;
  disabled?: boolean;
  min?: DateYMD;
  max?: DateYMD;

  /** Dispara quando o usuário pressiona Enter em qualquer input. */
  onEnter?: () => void;

  /** ---- URL Sync (opcional) ---- */
  syncUrl?: boolean;
  startKey?: string;
  endKey?: string;
  startLegacyKeys?: string[];
  endLegacyKeys?: string[];
  replaceHistory?: boolean;
};

DateRange({
  start,
  end,
  onChange,
  startLabel = "Data inicial",
  endLabel = "Data final",
  autoOrder = false,
  className,
  inputClassName = fieldControlBaseClass,
  required,
  disabled,
  min,
  max,
  onEnter,
  syncUrl = true,
  startKey = "initialDate",
  endKey = "finalDate",
  startLegacyKeys = ["dataInicial", "start"],
  endLegacyKeys = ["dataFinal", "end"],
  replaceHistory = true,
}: Props)
```

## DefaultButton

Botão HTML com variantes visuais e slots de ícone.

[Fonte](../../../apps/web/src/components/inputs/DefaultButton.tsx) · Exports: `DefaultButton` · Responsável: **Web** · Escopo: **shared**.

Encaminha atributos nativos; especifique type em formulários e disabled durante operações pendentes.

Acessibilidade: Mantém o comportamento nativo do button. Forneça texto ou aria-label e type explícito; o exemplo verifica teclado e disabled, sem certificar contraste ou leitor de tela.

Estados a verificar: type=submit aciona o formulário; type=button não envia. disabled impede novos cliques e ativação por teclado durante envio.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type DefaultButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary'
  iconLeft?: ReactNode
  iconRight?: ReactNode
}

DefaultButton({
  children,
  className = '',
  variant = 'primary',
  iconLeft,
  iconRight,
  ...rest
}: DefaultButtonProps)
```

### Ação controlada e envio pendente

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/button.example.tsx) · Export: `ButtonExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useState } from "react";
import DefaultButton from "../../src/components/inputs/DefaultButton";

export function ButtonExample() {
  const [pending, setPending] = useState(false);
  const [submissions, setSubmissions] = useState(0);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setSubmissions((count) => count + 1);
      }}
    >
      <DefaultButton type="submit" disabled={pending}>
        Salvar exemplo
      </DefaultButton>
      <DefaultButton
        type="button"
        variant="secondary"
        onClick={() => setPending((value) => !value)}
      >
        {pending ? "Liberar ação" : "Simular envio"}
      </DefaultButton>
      <output aria-label="Envios confirmados">{submissions}</output>
    </form>
  );
}
```

## DefaultCheckbox

Checkbox com identidade visual compartilhada.

[Fonte](../../../apps/web/src/components/inputs/DefaultCheckbox.tsx) · Exports: `DefaultCheckbox` · Responsável: **Web** · Escopo: **shared**.

Controle checked/onChange no formulário e forneça nome acessível.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label?: string;
  hint?: string;
};

DefaultCheckbox({
  label,
  hint,
  className = "",
  ...rest
}: Props)
```

## DefaultInput

Input HTML com rótulo e slots laterais.

[Fonte](../../../apps/web/src/components/inputs/DefaultInput.tsx) · Exports: `DefaultInput` · Responsável: **Web** · Escopo: **shared**.

Encaminha atributos nativos. A exibição de label não garante associação htmlFor/id; confira o nome acessível na tela.

Acessibilidade: label é apenas visual na implementação atual. Forneça aria-label/aria-labelledby no input ou label externo associado por htmlFor/id; o exemplo verifica o nome acessível fornecido pelo consumidor.

Estados a verificar: Valor vazio e texto controlado pelo consumidor. disabled preserva o valor e impede edição até liberação.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type DefaultInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string
  iconLeft?: ReactNode
  iconRight?: ReactNode
}

DefaultInput({
  label,
  iconLeft,
  iconRight,
  className = '',
  ...rest
}: DefaultInputProps)
```

### Texto controlado com nome acessível

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/input.example.tsx) · Export: `InputExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useState } from "react";
import DefaultInput from "../../src/components/inputs/DefaultInput";

export function InputExample() {
  const [value, setValue] = useState("");
  const [disabled, setDisabled] = useState(false);
  return (
    <section>
      {/* O label visual atual não associa htmlFor; o consumidor fornece o nome acessível. */}
      <DefaultInput
        label="Descrição sintética"
        aria-label="Descrição sintética"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        disabled={disabled}
      />
      <button type="button" onClick={() => setDisabled((state) => !state)}>
        Alternar campo
      </button>
      <output aria-label="Descrição recebida">
        {value || "Sem descrição"}
      </output>
    </section>
  );
}
```

## DefaultSelect

Select HTML com estilo compartilhado.

[Fonte](../../../apps/web/src/components/inputs/DefaultSelect.tsx) · Exports: `DefaultSelect` · Responsável: **Web** · Escopo: **shared**.

Monte dentro de React Router, inclusive com syncUrl=false. onChangeValue recebe o tipo da option (number ou string); onChange nativo permanece compatível. Com handler tipado, syncUrl é true por padrão: escolha paramKey/legacyKeys para não colidir com outros filtros.

Acessibilidade: O select nativo mantém teclado e disabled; label visual não associa htmlFor/id. O consumidor fornece o nome acessível por aria-label/aria-labelledby ou label externo.

Estados a verificar: Seleção vazia, opção numérica e opção desabilitada. Inicialização por chave legada da URL, migração para paramKey e preservação dos demais parâmetros.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Option = { value: string | number; label: ReactNode; disabled?: boolean };

type Value = string | number | "";

type NativeSelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange"> & {
  /** onChange nativo (modo legado). Continua suportado. */
  onChange?: ChangeEventHandler<HTMLSelectElement>;
};

type BaseProps = NativeSelectProps & {
  label?: string;
  options: Option[];
  hint?: string;

  /** Valor controlado do select. */
  value: Value;

  /** Novo handler tipado. Agora é OPCIONAL (retrocompat). */
  onChangeValue?: (value: Value) => void;

  /** ---- URL Sync (opcional) ---- */
  syncUrl?: boolean;
  paramKey?: string;
  legacyKeys?: string[];
  replaceHistory?: boolean;

  /**
   * Se true, quando a option original for number, o valor emitido será number;
   * caso contrário string. Se suas options já usam number, detectamos sozinhos.
   */
  coerceNumber?: boolean;
};

DefaultSelect({
  label,
  options,
  className = "",
  hint,
  value,
  onChangeValue,

  // URL sync
  syncUrl = true,
  paramKey = "select",
  legacyKeys = ["opt", "value"],
  replaceHistory = true,
  coerceNumber,

  // onChange nativo (modo legado)
  onChange: nativeOnChange,
  ...rest
}: BaseProps)
```

### Seleção numérica e URL local

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/select.example.tsx) · Export: `SelectExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useState } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import DefaultSelect from "../../src/components/inputs/DefaultSelect";

function Selection() {
  const [value, setValue] = useState<string | number>("");
  const location = useLocation();
  return (
    <section>
      <DefaultSelect
        label="Loja sintética"
        aria-label="Loja sintética"
        value={value}
        onChangeValue={setValue}
        paramKey="exampleStore"
        legacyKeys={["oldStore"]}
        options={[
          { value: "", label: "Selecione" },
          { value: 1, label: "Loja exemplo 1" },
          { value: 2, label: "Loja exemplo 2" },
          { value: 3, label: "Loja indisponível", disabled: true },
        ]}
      />
      <output aria-label="Tipo e seleção">
        {typeof value}:{value}
      </output>
      <output aria-label="Consulta local">{location.search}</output>
    </section>
  );
}

export function SelectExample() {
  // O select usa hooks de Router mesmo quando syncUrl=false; o exemplo fornece o contexto real.
  return (
    <MemoryRouter initialEntries={["/?oldStore=2&preserve=yes"]}>
      <Selection />
    </MemoryRouter>
  );
}
```

## DefaultTextarea

Área de texto com estilo compartilhado.

[Fonte](../../../apps/web/src/components/inputs/DefaultTextarea.tsx) · Exports: `DefaultTextarea` · Responsável: **Web** · Escopo: **shared**.

Encaminhe atributos nativos, limite e validação do campo conforme o DTO.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  hint?: string;
};

DefaultTextarea({
  label,
  hint,
  className = "",
  ...rest
}: Props)
```

## MonthYear

Filtro de competência mensal.

[Fonte](../../../apps/web/src/components/inputs/MonthYear.tsx) · Exports: `MonthYear` · Responsável: **Web** · Escopo: **shared**.

Preserve o contrato de valor e a sincronização de URL quando habilitada; não tratar competência como timestamp UTC.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type YearMonth = string;

type Props = {
  /** Valor controlado em "YYYY-MM" */
  value: YearMonth;
  /** Dispara com o próximo valor (YYYY-MM) */
  onChange: (next: YearMonth) => void;

  label?: string;

  className?: string;
  inputClassName?: string;

  required?: boolean;
  disabled?: boolean;
  /** Limites em "YYYY-MM" (ex.: "2024-01") */
  min?: YearMonth;
  max?: YearMonth;

  /** Dispara quando o usuário pressiona Enter no input. */
  onEnter?: () => void;

  /** ---- URL Sync (opcional) ---- */
  syncUrl?: boolean;
  /** Nome do parâmetro na URL (ex.: ?month=2025-11) */
  key?: string;
  /** Chaves legadas aceitas na leitura inicial (removidas na normalização) */
  legacyKeys?: string[];
  /** Se true, usa history.replace ao escrever na URL (default: true) */
  replaceHistory?: boolean;
};

MonthYear({
  value,
  onChange,
  label = "Mês",

  className,
  inputClassName = fieldControlBaseClass,

  required,
  disabled,
  min,
  max,

  onEnter,

  syncUrl = true,
  key: urlKey = "month",
  legacyKeys = ["competencia", "mes"],
  replaceHistory = true,
}: Props)
```

## MultiSelect

Seleção controlada local ou remota, com modos múltiplo e único.

[Fonte](../../../apps/web/src/components/inputs/MultiSelect.tsx) · Exports: `MultiSelect` · Responsável: **Web** · Escopo: **shared**.

Use IDs únicos após String(value) e forneça ariaLabel. O modo múltiplo emite strings; single conserva o tipo da opção. No modo local, selecionar todas usa todas as opções habilitadas, mesmo com busca. No remoto, só altera as opções carregadas e preserva outras seleções. O consumidor coordena busca, páginas, retry, autorização e cache de rótulos. Consulte docs/components/multi-select.md.

Acessibilidade: ariaLabel nomeia o botão, a busca e a listbox; linhas usam option/aria-selected. Setas movem o foco DOM, pulam opções desabilitadas e posicionam a janela virtual. Enter/Espaço ativam o botão focado; Tab segue os controles montados. No inline, Escape/seleção única restauram o gatilho se o foco ainda estiver no menu; clique externo e foco do consumidor são preservados. Revise desativação e leitor de tela no consumidor; os testes não certificam conformidade completa.

Estados a verificar: Valor sem opção usa selectedLabels ou o ID como rótulo; trocar options não limpa o valor controlado. Remoto mostra loading, falha/retry, mais páginas e limite; virtualized reduz as linhas montadas e portal usa Popover MUI. disabled fecha o menu inline/portal e bloqueia seleção, busca e callbacks remotos sem limpar valores ou cancelar a consulta do consumidor; reabilitar não reabre o menu. Os botões de lote, limpeza, Carregar mais e retry usam Enter/Espaço nativos; o destaque das opções não intercepta essas ações. O consumidor mantém a coordenação dos callbacks remotos. Setas movem o foco DOM entre opções habilitadas sem circular; opções virtualizadas recebem foco após montar. Busca sem resultados ou só com opções desabilitadas mantém o foco na busca. No inline, Escape e seleção única restauram o foco ao gatilho habilitado se o foco ainda estiver no menu; clique externo e foco escolhido pelo consumidor são preservados. O portal mantém a restauração MUI. O exemplo verifica seleção local, busca, ações em lote, teclado, disabled, vazio, páginas, erro, retry, limite e seleção única.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type Option = {
  value: string | number;
  label: string;
  disabled?: boolean;
};

type Props = {
  options: Option[];
  value: Array<string | number>;
  onChange: (values: Array<string | number>) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  searchable?: boolean;
  showSelectAll?: boolean;
  clearable?: boolean;
  maxMenuHeight?: number;
  ariaLabel?: string;
  selectedLabels?: Record<string, string>;
  showValueInLabel?: boolean;
  single?: boolean;
  portal?: boolean;
  virtualized?: boolean;
  onOpenChange?: (open: boolean) => void;
  remote?: {
    search: string;
    onSearch: (search: string) => void;
    loading: boolean;
    hasMore: boolean;
    onLoadMore: () => void;
    error?: string;
    onRetry: () => void;
    capped?: boolean;
  };
};

MultiSelect({
  options,
  value,
  onChange,
  placeholder = "Selecione...",
  className,
  disabled,
  searchable = true,
  showSelectAll = true,
  clearable = true,
  maxMenuHeight = 240,
  ariaLabel,
  selectedLabels,
  showValueInLabel = false,
  single = false,
  portal = false,
  virtualized = false,
  onOpenChange,
  remote,
}: Props)
```

### Seleção local, páginas sintéticas e seleção única

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/multi-select.example.tsx) · Export: `MultiSelectExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useState } from "react";
import MultiSelect, { type Option } from "../../src/components/inputs/MultiSelect";

const options: Option[] = [
  { value: 1, label: "Alfa" },
  { value: 2, label: "Beta" },
  { value: 3, label: "Indisponível", disabled: true },
  { value: 4, label: "Gama" },
];
const catalog: Option[] = Array.from({ length: 240 }, (_, index) => ({
  value: 1001 + index,
  label: "Item sintético " + String(index + 1).padStart(3, "0"),
}));
const describe = (values: Array<string | number>) =>
  values.map(value => typeof value + ":" + value).join(",") || "vazia";

function LocalSelection() {
  const [value, setValue] = useState<Array<string | number>>([1]);
  const [disabled, setDisabled] = useState(false);
  const [empty, setEmpty] = useState(false);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setDisabled(current => !current)}>Alternar disponibilidade</button>
        <button type="button" onClick={() => setEmpty(current => !current)}>Alternar opções vazias</button>
      </div>
      <MultiSelect options={empty ? [] : options} value={value} onChange={setValue}
        ariaLabel="Seleção local sintética" disabled={disabled} />
      <output aria-label="Valores locais">{describe(value)}</output>
    </section>
  );
}

function RemoteSelection() {
  const [value, setValue] = useState<Array<string | number>>([9001]);
  const [items, setItems] = useState<Option[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [append, setAppend] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState("");
  const [capped, setCapped] = useState(false);
  const [requests, setRequests] = useState(1);
  function start(nextAppend: boolean) {
    setAppend(nextAppend); setLoading(true); setError("");
    setRequests(current => current + 1);
  }
  function finish() {
    const query = search.trim().toLowerCase();
    const matches = catalog.filter(option => option.label.toLowerCase().includes(query) || String(option.value).includes(query));
    const limit = append ? items.length + 120 : 120;
    setItems(matches.slice(0, limit)); setHasMore(matches.length > limit);
    setLoading(false);
  }
  return (
    <section className="space-y-3">
      <p>Feche o menu para concluir ou falhar a consulta sintética. Nenhuma consulta usa a rede.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={!loading} onClick={finish}>Concluir página sintética</button>
        <button type="button" disabled={!loading} onClick={() => { setLoading(false); setError("Falha sintética de opções"); }}>Falhar página sintética</button>
        <button type="button" onClick={() => setCapped(current => !current)}>Alternar limite de opções</button>
      </div>
      <MultiSelect options={items} value={value} onChange={setValue} ariaLabel="Seleção remota sintética"
        selectedLabels={{ "9001": "Item preservado" }} showValueInLabel portal virtualized
        remote={{
          search, loading, hasMore, error, capped,
          onSearch: next => { setSearch(next); setItems([]); setHasMore(true); start(false); },
          // O consumidor coordena as páginas e bloqueia chamadas concorrentes.
          onLoadMore: () => { if (!loading && !error && !capped && hasMore) start(true); },
          onRetry: () => start(append),
        }} />
      <output aria-label="Valores remotos">{describe(value)}</output>
      <output aria-label="Total selecionado">{value.length}</output>
      <output aria-label="Opções carregadas">{items.length}</output>
      <output aria-label="Consultas sintéticas">{requests}</output>
      <output aria-label="Busca remota">{search}</output>
    </section>
  );
}

function SingleSelection() {
  const [value, setValue] = useState<Array<string | number>>([]);
  return (
    <section className="space-y-3">
      <MultiSelect options={options} value={value} onChange={setValue} single portal searchable={false}
        ariaLabel="Seleção única sintética" showValueInLabel />
      <output aria-label="Valor único">{describe(value)}</output>
    </section>
  );
}

export function MultiSelectExample() {
  const [mode, setMode] = useState("local");
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-3" aria-label="Modos da demonstração">
        <button type="button" onClick={() => setMode("local")}>Modo local</button>
        <button type="button" onClick={() => setMode("remote")}>Modo remoto</button>
        <button type="button" onClick={() => setMode("single")}>Modo único</button>
      </div>
      {mode === "local" ? <LocalSelection /> : mode === "remote" ? <RemoteSelection /> : <SingleSelection />}
    </section>
  );
}
```

## SingleDate

Filtro de data YYYY-MM-DD.

[Fonte](../../../apps/web/src/components/inputs/SingleDate.tsx) · Exports: `SingleDate` · Responsável: **Web** · Escopo: **shared**.

A sincronização com URL é habilitada por padrão. Precisa do Router; confira date e chaves legadas. A prop key sofre a semântica reservada do React; não depender dela como prop comum.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type DateYMD = string;

type Props = {
  /** Valor controlado em "YYYY-MM-DD" */
  value: DateYMD;
  /** Dispara com o próximo valor (YYYY-MM-DD) */
  onChange: (next: DateYMD) => void;

  label?: string;

  className?: string;
  inputClassName?: string;

  required?: boolean;
  disabled?: boolean;
  min?: DateYMD;
  max?: DateYMD;

  /** Dispara quando o usuário pressiona Enter no input. */
  onEnter?: () => void;

  /** ---- URL Sync (opcional) ---- */
  syncUrl?: boolean;
  /** Nome do parâmetro na URL (ex.: ?date=2025-10-01) */
  key?: string;
  /** Chaves legadas aceitas na leitura inicial (todas removidas na normalização) */
  legacyKeys?: string[];
  /** Se true, usa history.replace ao escrever na URL (default: true) */
  replaceHistory?: boolean;
};

SingleDate({
  value,
  onChange,
  label = "Data",

  className,
  inputClassName = fieldControlBaseClass,

  required,
  disabled,
  min,
  max,

  onEnter,

  syncUrl = true,
  key: urlKey = "date",
  legacyKeys = ["data", "dt", "dia"],
  replaceHistory = true,
}: Props)
```

## StoreMultiSelect

Seleção de várias lojas no contexto autorizado.

[Fonte](../../../apps/web/src/components/inputs/StoreMultiSelect.tsx) · Exports: `StoreMultiSelect` · Responsável: **Web** · Escopo: **shared**.

Exige permissionCode e AuthContext/Router. Consulta /api/stores/options com JWT e combina as opções com as concessões do contexto. Por padrão sincroniza storeIds (legado lojas), inclui inativas e seleciona automaticamente a única opção. O endpoint de negócio precisa validar o acesso. Consulte docs/api/stores.md.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Carga, falha de fetch e lista vazia desabilitam o input; a falha tem mensagem visível. onlyActive remove inativas, inclusive da seleção atual. Após carga/permissões, compara IDs como strings e remove valores fora das opções. A normalização não espera um marcador de carga bem-sucedida; verificar preservação de seleção em falha na tela consumidora.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Store = {
  id: number;
  description: string;
  storeName: string;
  activeStatus: boolean;
  cnpj: string;
};

type Permission = {
  code: string;
  global: boolean;
  stores: number[];
  useStorePermission: boolean;
};

type Props = {
  /** Código da permissão que rege o acesso às lojas (ex.: "stock-analysis:consultar") */
  permissionCode: string;
  /** IDs selecionados (números ou strings) */
  value: Array<number | string>;
  /** Callback de alteração */
  onChange: (ids: Array<number | string>) => void;
  /** Placeholder do botão */
  placeholder?: string;
  /** Se true, auto-seleciona a única loja disponível */
  autoSelectIfSingle?: boolean;
  /** Filtrar somente lojas ativas */
  onlyActive?: boolean;
  className?: string;

  /** ---- URL Sync (opcional) ---- */
  /** Habilita/desabilita sincronização com a URL */
  syncUrl?: boolean;
  /** Nome do parâmetro para escrever (ex.: "storeIds") */
  urlParamKey?: string;
  /** Chaves legadas aceitas para leitura inicial (ex.: ["lojas"]) */
  legacyUrlKeys?: string[];
  /** Usa replace ao atualizar a URL (true = não polui histórico) */
  replaceHistory?: boolean;
};

StoreMultiSelect({
  permissionCode,
  value,
  onChange,
  placeholder = "Selecione as lojas...",
  autoSelectIfSingle = true,
  onlyActive = false,
  className,

  // URL sync (opcional)
  syncUrl = true,
  urlParamKey = "storeIds",
  legacyUrlKeys = ["lojas"],
  replaceHistory = true,
}: Props)
```

## StoreSelect

Seleção de uma loja no contexto autorizado.

[Fonte](../../../apps/web/src/components/inputs/StoreSelect.tsx) · Exports: `StoreSelect` · Responsável: **Web** · Escopo: **shared**.

Usa AuthContext e Router; permissionCode é opcional. Consulta /api/stores/options com JWT e combina as opções com as concessões do contexto. Por padrão syncUrl=false, onlyActive=false e autoSelectIfSingle=true. Com syncUrl, usa storeId e lê loja como legado. O endpoint de negócio precisa validar o acesso. Consulte docs/api/stores.md.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Preserva o valor controlado durante a carga e em falha; só normaliza após opções carregadas e permissões disponíveis. onlyActive mantém a loja inativa já selecionada, desde que continue permitida; outras inativas ficam fora das novas escolhas. Após carga válida, limpa seleção fora das opções e seleciona a única loja disponível quando autoSelectIfSingle=true.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Store = {
  id: number;
  description: string;
  storeName: string;
  activeStatus: boolean;
  cnpj: string;
};

type Permission = {
  code: string;
  global: boolean;
  stores: number[];
  useStorePermission: boolean;
};

type Props = {
  /** Código da permissão que rege o acesso às lojas (ex.: "stock-analysis:consultar"). Opcional: se omitido, não restringe por permissão */
  permissionCode?: string;
  /** ID selecionado */
  value?: number | string | null;
  /** Callback de alteração */
  onChange: (id: number | null) => void;
  /** Placeholder do select */
  placeholder?: string;
  /** Filtrar somente lojas ativas */
  onlyActive?: boolean;
  className?: string;
  disabled?: boolean;

  /** ---- URL Sync (opcional) ---- */
  /** Habilita/desabilita sincronização com a URL */
  syncUrl?: boolean;
  /** Nome do parâmetro para escrever (ex.: "storeId") */
  urlParamKey?: string;
  /** Chaves legadas aceitas para leitura inicial (ex.: ["loja"]) */
  legacyUrlKeys?: string[];
  /** Usa replace ao atualizar a URL (true = não polui histórico) */
  replaceHistory?: boolean;
  /** Auto‑seleciona a única loja disponível */
  autoSelectIfSingle?: boolean;
};

StoreSelect({
  permissionCode,
  value = null,
  onChange,
  placeholder = "Selecione a loja…",
  onlyActive = false,
  className,
  disabled,
  syncUrl = false,
  urlParamKey = "storeId",
  legacyUrlKeys = ["loja"],
  replaceHistory = true,
  autoSelectIfSingle = true,
}: Props)
```

## TimezoneSelect

Seleção de fuso horário.

[Fonte](../../../apps/web/src/components/inputs/TimezoneSelect.tsx) · Exports: `TimezoneSelect` · Responsável: **Web** · Escopo: **shared**.

Use o identificador de fuso esperado pelo serviço e não substitua por deslocamento UTC fixo.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type ControlledSelectProps = Pick<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  "name" | "id" | "required" | "value" | "onChange" | "onBlur" | "tabIndex" | "autoFocus" | "form"
>;

type Props = ControlledSelectProps & {
  label?: string;
  preferred?: string[];
  showOffset?: boolean;
  includeUTC?: boolean;
  searchable?: boolean;
  hint?: string;
  className?: string;
  disabled?: boolean;
};

TimezoneSelect({
  label = "Time zone",
  preferred = ["America/Sao_Paulo", "UTC"],
  showOffset = true,
  includeUTC = true,
  searchable = true,
  hint,
  value,
  onChange,
  className = "",
  disabled,
  name,
  id,
  tabIndex,
  autoFocus,
}: Props)
```

## ContentLoader

Indicador de carregamento dentro do conteúdo.

[Fonte](../../../apps/web/src/components/loading/ContentLoader.tsx) · Exports: `ContentLoader` · Responsável: **Web** · Escopo: **shared**.

Use em consultas locais à região da tela, preservando o contexto de navegação.

Acessibilidade: Renderiza role=status e aria-live=polite, com GIF decorativo de alt vazio. Não é modal nem gerencia foco; o consumidor controla interação durante a operação.

Estados a verificar: open=false não monta status nem overlay. open=true cobre a área relativa do consumidor e apresenta a mensagem de carga.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = {
  open: boolean;
  label?: string;
};

ContentLoader({ open, label = "Carregando..." }: Props)
```

### Carga em área delimitada

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/loader.example.tsx) · Export: `LoaderExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useState } from "react";
import ContentLoader from "../../src/components/loading/ContentLoader";

export function LoaderExample() {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <button type="button" onClick={() => setOpen((value) => !value)}>
        {open ? "Concluir carga" : "Iniciar carga"}
      </button>
      <div className="relative h-32" aria-label="Área de conteúdo sintético">
        <p>O estado da operação pertence ao consumidor.</p>
        <ContentLoader open={open} label="Consultando exemplo..." />
      </div>
    </section>
  );
}
```

## FullscreenLoader

Indicador de carregamento que ocupa a tela.

[Fonte](../../../apps/web/src/components/loading/FullscreenLoader.tsx) · Exports: `FullscreenLoader` · Responsável: **Web** · Escopo: **shared**.

Reserve para transições que impedem uso do conteúdo completo.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = {
  open: boolean;
  label?: string;
  backdropClassName?: string; // opcional para customizar o escurecimento
};

FullscreenLoader({
  open,
  label = "Carregando...",
  backdropClassName = "bg-black/40", // leve escurecimento
}: Props)
```

## CodeDescriptionLookup

Lookup por código e descrição com opções locais.

[Fonte](../../../apps/web/src/components/lookup/CodeDescriptionLookup.tsx) · Exports: `CodeDescriptionLookup` · Responsável: **Web** · Escopo: **shared**.

Use quando o conjunto já está carregado; valor selecionado e texto digitado não são a mesma coisa.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type CodeDescriptionOption = {
  code: number;
  description: string;
};

type CodeDescriptionLookupProps = {
  code: number | null;
  options: CodeDescriptionOption[];
  onCodeChange: (code: number | null) => void;
  onValidityChange?: (isValid: boolean) => void;
  disabled?: boolean;
  codePlaceholder?: string;
  descriptionPlaceholder?: string;
  invalidCodeMessage?: string;
  maxSuggestions?: number;
  modalTitle?: string;
  modalLabelHeader?: string;
};

CodeDescriptionLookup({
  code,
  options,
  onCodeChange,
  onValidityChange,
  disabled = false,
  codePlaceholder = "Codigo",
  descriptionPlaceholder = "Descricao",
  invalidCodeMessage = "Codigo informado nao existe neste contexto.",
  maxSuggestions = 8,
  modalTitle = "Selecionar item",
  modalLabelHeader = "Descricao",
}: CodeDescriptionLookupProps)
```

## LookupSearchModal

Janela de busca e seleção usada pelos lookups.

[Fonte](../../../apps/web/src/components/lookup/LookupSearchModal.tsx) · Exports: `LookupSearchModal` · Responsável: **Web** · Escopo: **shared**.

Composição interna; forneça opções e confirme a seleção no componente dono do campo.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type LookupSearchItem = {
  id: number;
  label: string;
};

type LookupSearchModalProps = {
  open: boolean;
  title: string;
  search: string;
  onSearchChange: (value: string) => void;
  loading?: boolean;
  rows: LookupSearchItem[];
  onSelect: (id: number) => void;
  onClose: () => void;
  emptyMessage?: string;
  searchPlaceholder?: string;
  idHeader?: string;
  labelHeader?: string;
};

LookupSearchModal({
  open,
  title,
  search,
  onSearchChange,
  loading = false,
  rows,
  onSelect,
  onClose,
  emptyMessage = "Nenhum resultado encontrado.",
  searchPlaceholder = "Buscar...",
  idHeader = "ID",
  labelHeader = "Descricao",
}: LookupSearchModalProps)
```

## RemoteCodeDescriptionLookup

Lookup por código e descrição com pesquisa assíncrona.

[Fonte](../../../apps/web/src/components/lookup/RemoteCodeDescriptionLookup.tsx) · Exports: `RemoteCodeDescriptionLookup` · Responsável: **Web** · Escopo: **shared**.

Passe searchOptions do cliente da feature; trate falhas/escopo no serviço e mantenha value/onChange controlados.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type RemoteCodeDescriptionOption = {
  id: number;
  description: string;
};

type RemoteCodeDescriptionLookupProps = {
  value: RemoteCodeDescriptionOption | null;
  onChange: (option: RemoteCodeDescriptionOption | null) => void;
  searchOptions: (search: string) => Promise<RemoteCodeDescriptionOption[]>;
  disabled?: boolean;
  codePlaceholder?: string;
  descriptionPlaceholder?: string;
  invalidCodeMessage?: string;
  maxSuggestions?: number;
  modalTitle?: string;
  modalLabelHeader?: string;
};

RemoteCodeDescriptionLookup({
  value,
  onChange,
  searchOptions,
  disabled = false,
  codePlaceholder = "Codigo",
  descriptionPlaceholder = "Descricao",
  invalidCodeMessage = "Codigo informado nao existe neste contexto.",
  maxSuggestions = 8,
  modalTitle = "Selecionar item",
  modalLabelHeader = "Descricao",
}: RemoteCodeDescriptionLookupProps)
```

## ChangePasswordModal

Fluxo autenticado de alteração de senha.

[Fonte](../../../apps/web/src/components/modals/ChangePasswordModal.tsx) · Exports: `ChangePasswordModal` · Responsável: **Web** · Escopo: **application**.

Use o endpoint e tratamento de sessão existentes; nunca registrar conteúdo dos campos.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  token: string | null;
}

ChangePasswordModal({ open, onClose, token }: ChangePasswordModalProps)
```

## ConfirmModal

Confirmação reutilizável de ações.

[Fonte](../../../apps/web/src/components/modals/ConfirmModal.tsx) · Exports: `ConfirmModal` · Responsável: **Web** · Escopo: **shared**.

O consumidor controla open, loading, callbacks e efeito; abrir ou cancelar não confirma. Defaults Confirmar/Cancelar e tom primary; danger muda a cor. loading bloqueia os três botões e o backdrop. Confira o guia docs/components/dialogs.md antes de substituir ConfirmDialog do GridForm.

Acessibilidade: Há role dialog e aria-modal; o ícone tem nome Fechar e os demais botões têm seus textos. A implementação não associa título/descrição ao dialog nem coordena foco inicial, confinamento, restauração ou Escape. Não assumir as garantias MUI de WorkspaceDialog/ConfirmDialog. O exemplo verifica ativação nativa por teclado e loading; auditoria de foco/leitor de tela permanece pendente.

Estados a verificar: Fechado não monta; aberto exibe título e mensagem como texto com quebras de linha. Cancelar, Fechar e mousedown direto no backdrop chamam onCancel; interação no conteúdo não fecha. Durante loading, confirmar/cancelar/fechar e backdrop ficam bloqueados. O consumidor encerra loading e decide fechar no sucesso ou manter aberto para retry.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type ConfirmModalProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmTone?: "primary" | "danger";
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  confirmTone = "primary",
  loading = false,
  onCancel,
  onConfirm,
}: ConfirmModalProps)
```

### Confirmação, cancelamento, resposta pendente e retry sintéticos

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/confirm-modal.example.tsx) · Export: `ConfirmModalExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useState } from "react";
import ConfirmModal from "../../src/components/modals/ConfirmModal";

export function ConfirmModalExample() {
  const [mode, setMode] = useState<"primary" | "danger" | null>(null);
  const [pending, setPending] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [effects, setEffects] = useState(0);
  const [cancellations, setCancellations] = useState(0);
  const [error, setError] = useState("");

  function open(tone: "primary" | "danger") {
    setError("");
    setMode(tone);
  }
  function finish(succeeded: boolean) {
    setPending(false);
    if (succeeded) {
      setEffects((value) => value + 1);
      setMode(null);
    } else {
      setError("Falha sintética; confirme novamente para tentar outra vez.");
    }
  }

  return (
    <section>
      <p>A resposta é controlada pelos botões sintéticos, sem API.</p>
      <button type="button" onClick={() => open("primary")}>
        Abrir confirmação padrão
      </button>
      <button type="button" onClick={() => open("danger")}>
        Abrir exclusão sintética
      </button>
      <output aria-label="Tentativas de confirmação">{attempts}</output>
      <output aria-label="Efeitos confirmados">{effects}</output>
      <output aria-label="Cancelamentos de confirmação">{cancellations}</output>
      <output aria-label="Resposta de confirmação">{error || "Sem falha"}</output>
      {pending && (
        <div className="fixed bottom-4 right-4 z-[80] space-x-2 bg-white p-3 text-black"
          role="group" aria-label="Resposta sintética da confirmação">
          <button type="button" onClick={() => finish(true)}>
            Concluir confirmação sintética
          </button>
          <button type="button" onClick={() => finish(false)}>
            Falhar confirmação sintética
          </button>
        </div>
      )}
      <ConfirmModal
        open={mode !== null}
        title="Confirmar ação sintética"
        message={"Texto <strong>literal</strong>.\nSegunda linha da confirmação."}
        confirmTone={mode ?? "primary"}
        confirmLabel={mode === "danger" ? pending ? "Excluindo..." : "Excluir" : undefined}
        loading={pending}
        onCancel={() => {
          setCancellations((value) => value + 1);
          setMode(null);
        }}
        onConfirm={() => {
          setAttempts((value) => value + 1);
          setError("");
          setPending(true);
        }}
      />
    </section>
  );
}
```

## NotificationDetailsModal

Detalhamento de uma notificação do usuário.

[Fonte](../../../apps/web/src/components/modals/NotificationDetailsModal.tsx) · Exports: `NotificationDetailsModal` · Responsável: **Web** · Escopo: **application**.

Passe NotificationRecipient já carregado e controle open/onClose no consumidor. Exibe somente título, createdAt e mensagem; não marca leitura, consulta API ou navega a partir de data. Usado por Layout e NotificationsPage. Contrato em docs/api/notifications.md; composição em docs/components/dialogs.md.

Acessibilidade: Há role dialog e aria-modal e botão Fechar nomeado; o título não está associado por aria-labelledby. Não há coordenação própria de Escape, foco inicial, confinamento ou restauração. O exemplo verifica teclado no botão de fechamento, texto e viewport estreita; não certifica leitor de tela ou conteúdo arbitrariamente longo.

Estados a verificar: open false ou item null não montam o dialog, mesmo com open true e item ausente. Data válida usa toLocaleString do navegador; data inválida preserva o texto. Título e mensagem são texto, sem interpretar HTML; mensagem mantém quebras de linha. Fechar e mousedown direto no backdrop chamam onClose; interação no conteúdo não fecha. Não oferece estados próprios de loading/erro.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
interface NotificationDetailsModalProps {
  open: boolean;
  onClose: () => void;
  item: NotificationRecipient | null;
}

NotificationDetailsModal({
  open,
  onClose,
  item,
}: NotificationDetailsModalProps)
```

### Detalhes sem efeitos, ausência de item e data legada

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/notification-details.example.tsx) · Export: `NotificationDetailsExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useState } from "react";
import NotificationDetailsModal from "../../src/components/modals/NotificationDetailsModal";
import type { NotificationRecipient } from "../../src/services/notifications";

const recipient: NotificationRecipient = {
  id: 901,
  notificationId: 801,
  userId: 501,
  readAt: null,
  notification: {
    id: 801,
    type: "synthetic",
    title: "Aviso sintético <b>literal</b>",
    message: "Mensagem <strong>literal</strong>.\nSegunda linha do aviso.",
    data: { destination: "synthetic-only" },
    createdAt: "2026-11-18T12:30:00.000Z",
  },
};

export function NotificationDetailsExample() {
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState<NotificationRecipient | null>(recipient);
  const [closes, setCloses] = useState(0);
  function show(value: NotificationRecipient | null) {
    setItem(value);
    setOpen(true);
  }
  return (
    <section>
      <p>Somente apresentação; abrir detalhes não marca leitura nem navega.</p>
      <button type="button" onClick={() => show(recipient)}>
        Ver aviso sintético
      </button>
      <button type="button" onClick={() => show(null)}>
        Abrir sem destinatário
      </button>
      <button type="button" onClick={() => show({ ...recipient,
        notification: { ...recipient.notification, createdAt: "data legada inválida" },
      })}>
        Ver aviso com data inválida
      </button>
      <output aria-label="Fechamentos de detalhes">{closes}</output>
      <output aria-label="Leitura do aviso">{item?.readAt ?? "Não lida"}</output>
      <NotificationDetailsModal open={open} item={item} onClose={() => {
        setCloses((value) => value + 1);
        setOpen(false);
      }} />
    </section>
  );
}
```

## ScreenPermissionsModal

Edita as permissões de uma tela para vários usuários, no escopo global ou por loja.

[Fonte](../../../apps/web/src/components/modals/ScreenPermissionsModal.tsx) · Exports: `ScreenPermissionsModal` · Responsável: **Web** · Escopo: **application**.

Informe os códigos da tela e a identidade do operador. O filtro de nomes preserva as edições ocultas. O operador e o usuário zero ficam bloqueados na grade. A API autoriza cada pedido.

Acessibilidade: Cada caixa Global identifica a permissão e o usuário. Falhas usam role=alert. O diálogo tem botão Fechar e não coordena captura de foco nem Escape.

Estados a verificar: Salvar fica disponível quando há mudanças. A edição e o fechamento ficam bloqueados durante as gravações e a confirmação. Após uma falha parcial, Alterado identifica as diferenças pendentes. Salvar reenvia apenas essas diferenças. Se a API confirmar que um usuário foi excluído, a modal avisa e retira somente a linha dele. Os demais rascunhos continuam disponíveis. Quando o catálogo desabilita a seleção por loja, vínculos existentes aparecem como informação. Alterar Global preserva esses vínculos. Se a consulta de confirmação falhar, Recarregar consulta os acessos sem repetir as gravações. Fechar a modal descarta o rascunho local.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = {
  open: boolean;
  title: string;
  token: string | null;
  currentUserId: number | null;
  requiredPermissions: string[];
  onClose: () => void;
};

ScreenPermissionsModal({
  open,
  title,
  token,
  currentUserId,
  requiredPermissions,
  onClose,
}: Props)
```

## WorkspaceDialog

Dialog MUI para área de trabalho com título e conteúdo.

[Fonte](../../../apps/web/src/components/modals/WorkspaceDialog.tsx) · Exports: `WorkspaceDialog` · Responsável: **Web** · Escopo: **shared**.

É aberto enquanto montado. busy e nestedDialog impedem fechamento; forneça onClose e preserve o fluxo de diálogo aninhado.

Acessibilidade: Dialog MUI associa aria-labelledby ao título e gerencia foco. O botão fechar usa aria-label com o título. O exemplo verifica teclado, foco e política de fechamento; um diálogo filho real ainda precisa de teste no consumidor.

Estados a verificar: Fechado quando desmontado; quando montado, abre com título e conteúdo. busy ou nestedDialog bloqueiam Escape, backdrop e botão fechar. Ao liberar, o fechamento por Escape restaura foco no acionador; nestedDialog desativa enforceFocus para o diálogo filho.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
WorkspaceDialog({
  title,
  children,
  onClose,
  busy = false,
  fullHeight = false,
  nestedDialog = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  fullHeight?: boolean;
  nestedDialog?: boolean;
})
```

### Área de trabalho com estados de fechamento

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/dialog.example.tsx) · Export: `DialogExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useState } from "react";
import WorkspaceDialog from "../../src/components/modals/WorkspaceDialog";

export function DialogExample() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nested, setNested] = useState(false);
  return (
    <section>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir área de exemplo
      </button>
      {open && (
        <WorkspaceDialog
          title="Área sintética"
          onClose={() => setOpen(false)}
          busy={busy}
          nestedDialog={nested}
        >
          <p>Fechamento depende do estado do consumidor.</p>
          <button type="button" onClick={() => setBusy((value) => !value)}>
            {busy ? "Concluir envio" : "Iniciar envio"}
          </button>
          <button type="button" onClick={() => setNested((value) => !value)}>
            {nested
              ? "Encerrar contexto aninhado"
              : "Simular contexto aninhado"}
          </button>
        </WorkspaceDialog>
      )}
    </section>
  );
}
```

## ColumnMultiSelectFilter

Filtro de coluna por múltiplos valores.

[Fonte](../../../apps/web/src/components/table/ColumnMultiSelectFilter.tsx) · Exports: `ColumnMultiSelectFilter` · Responsável: **Web** · Escopo: **shared**.

Controle estado no dono da tabela e preserve a interpretação de seleção vazia.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type ColumnMultiSelectFilterOption = {
  value: string | number;
  label: string;
  disabled?: boolean;
};

type ColumnMultiSelectFilterProps = {
  options: ColumnMultiSelectFilterOption[];
  selectedValues: Array<string | number>;
  onChange: (values: Array<string | number>) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  searchable?: boolean;
  maxHeight?: number;
  menuWidth?: number;
  align?: "left" | "right";
  showSelectAll?: boolean;
  triggerVariant?: "select" | "icon";
};

ColumnMultiSelectFilter({
  options,
  selectedValues,
  onChange,
  label,
  placeholder = "Todos",
  disabled = false,
  className,
  searchable,
  maxHeight = 240,
  menuWidth = 320,
  align = "left",
  showSelectAll = true,
  triggerVariant = "select",
}: ColumnMultiSelectFilterProps)
```

## ExportButtons

Controles compartilhados de exportação.

[Fonte](../../../apps/web/src/components/table/ExportButtons.tsx) · Exports: `ExportButtons` · Responsável: **Web** · Escopo: **shared**.

Use handlers da exportação existente; não supor que a seleção virtual contém todas as linhas.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = {
  onExcel?: () => void;
  onPDF?: () => void;
  disabled?: boolean;
  excelDisabled?: boolean;
  pdfDisabled?: boolean;
  className?: string;
  excelTitle?: string;
  pdfTitle?: string;
};

ExportButtons({
  onExcel,
  onPDF,
  disabled = false,
  excelDisabled = false,
  pdfDisabled = false,
  className = "",
  excelTitle = "Exportar Excel (.xlsx)",
  pdfTitle = "Exportar PDF (.pdf)",
}: Props)
```

## PaginationBar

Controles de paginação da listagem.

[Fonte](../../../apps/web/src/components/table/PaginationBar.tsx) · Exports: `PaginationBar` · Responsável: **Web** · Escopo: **shared**.

Informe contadores coerentes com a fonte e limite de página.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = {
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;

  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;

  pageSizeOptions?: PageSizeOption[];
  className?: string;
};

type PageSizeOption =
  | number
  | {
      value: number;
      label: string;
    };

PaginationBar({
  total,
  page,
  pageSize,
  loading = false,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  className,
}: Props)
```

## SimpleTable

Tabela com ordenação, filtros de cabeçalho, pinagem, rodapé, exportação e virtualização.

[Fonte](../../../apps/web/src/components/table/SimpleTable.tsx) · Exports: `SimpleTable` · Responsável: **Web** · Escopo: **shared**.

Use virtualizeLocalRows para dados locais e virtualRows com um provedor de blocos. Para expandir linhas, controle a seleção no consumidor e use rowDetail. A tabela mede o registro e o detalhe juntos.

Acessibilidade: Use ariaLabel para nomear a tabela. O consumidor controla a navegação por teclado com rowTabIndex e onRowKeyDown e indica aria-expanded no botão que abre o detalhe.

Estados a verificar: Sem linhas: emptyMessage; durante loading: mensagem de carga, sem exibir linhas antigas. Falha é estado do consumidor, representado por emptyMessage/alerta e dados coerentes. Linhas locais: ordenação estável e callback de seleção; virtualização remota/local tem cenários próprios.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type Align = "left" | "center" | "right";

export type SortDirection = "asc" | "desc";

export type SortState = { key: string; direction: SortDirection };

export type Column<T> = {
  key: string;
  header: React.ReactNode;
  /** Independent header controls, outside the sorting target. */
  headerAction?: React.ReactNode;
  groupHeader?: React.ReactNode;
  groupHeaderKey?: string;
  groupHeaderClassName?: string;
  field?: keyof T;
  cell?: (row: T, rowIndex: number) => React.ReactNode;
  align?: Align;
  thClassName?: string;
  tdClassName?: string | ((row: T, rowIndex: number) => string);
  width?: string | number;
  /** Pinned columns require a pixel width (160px by default). */
  sticky?: "left";

  /** ---- Ordenação ---- */
  sortable?: boolean;
  sortAccessor?: (row: T) => unknown;
  sortCompare?: (a: unknown, b: unknown, dir: SortDirection) => number;

  /** ---- Redimensionamento ---- */
  resizable?: boolean;
  minWidth?: number; // px
  maxWidth?: number; // px

  /** ---- Estouro de conteúdo ---- */
  /** 'ellipsis' (default) => corta com … em uma linha; 'wrap' => quebra de linha */
  overflow?: "ellipsis" | "wrap";

  /** ---- popup no duplo clique ---- */
  expandOnDblClick?: boolean;
  fullFormatter?: (value: any, row: T, rowIndex: number) => string;
  fullTitle?: (row: T, rowIndex: number) => string;
};

export type TableExportOptions<T> = {
  /** Habilita exportação e escolhe quais botões mostrar */
  enabled?: boolean; // default: false
  excel?: boolean; // default: true se enabled
  pdf?: boolean; // default: true se enabled
  /** Nome base do arquivo (sem extensão) */
  filename?: string; // default: "export"
  /** Nome da planilha (Excel) */
  sheetName?: string; // default: "Dados"
  /** Cabeçalhos de override (para headers JSX complexos) */
  headersOverride?: (string | undefined)[];
  /** Normalizador de célula (para converter JSX/objetos) */
  mapCell?: (
    value: unknown,
    row: T,
    col: Column<T>,
    rowIndex: number,
  ) => string | number | null | undefined;
  /** Opções específicas de PDF (orientação, margem, título, etc.) */
  pdfOptions?: ExportPDFOptions<T>["pdf"];
  /**
   * Render customizado do toolbar. Recebe handlers prontos.
   * Use para trocar os botões padrão pelo seu componente.
   */
  renderControls?: (ctx: {
    onExcel: () => void;
    onPDF: () => void;
  }) => React.ReactNode;
};

export type TableFooterRow = {
  cells: Record<string, React.ReactNode>;
  sticky?: boolean;
  rowClassName?: string;
  cellClassName?: string;
};

export type VirtualRows<T> = {
  count: number;
  getRow: (index: number) => T | undefined;
  estimateSize?: number;
  overscan?: number;
  onRangeChange?: (start: number, end: number) => void;
  resetKey?: string;
  /** Enable for wrapped/custom cells; fixed-height mode defaults to 40px. */
  measureRows?: boolean;
};

type Props<T> = {
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  emptyMessage?: React.ReactNode;

  wrapperClassName?: string;
  tableClassName?: string;
  ariaLabel?: string;

  headerWrapperClassName?: string;
  headerRowClassName?: string;
  headerCellClassName?: string;

  bodyClassName?: string;
  rowBaseClassName?: string;
  cellBaseClassName?: string;

  stickyHeader?: boolean;

  getRowKey?: (row: T, idx: number) => React.Key;
  onRowClick?: (row: T, idx: number) => void;
  onRowDoubleClick?: (row: T, idx: number) => void;
  onRowKeyDown?: (
    row: T,
    idx: number,
    event: React.KeyboardEvent<HTMLTableRowElement>,
  ) => void;
  rowClassName?: (row: T, idx: number) => string;
  rowTabIndex?: (row: T, idx: number) => number | undefined;
  rowAriaSelected?: (row: T, idx: number) => boolean | undefined;
  /** Return null to collapse. The owner controls which records are expanded. */
  rowDetail?: (row: T, index: number) => React.ReactNode;

  defaultSort?: SortState;
  sortState?: SortState | null;
  onSortChange?: (next: SortState | null) => void;
  disableLocalSort?: boolean;
  /** Optional local page, applied after sorting the complete bounded dataset. */
  pagination?: { page: number; pageSize: number };
  /** Supply a bounded-height wrapperClassName. Sorting is always remote. */
  virtualRows?: VirtualRows<T>;
  /** Virtualize the complete local dataset instead of paging; retain sorting and exports. */
  virtualizeLocalRows?: Pick<VirtualRows<T>, "estimateSize" | "overscan" | "measureRows">;
  /** Optional lightweight scroll restoration for callers that remount remote data. */
  initialScrollTop?: number;
  onScrollTopChange?: (scrollTop: number) => void;
  scrollRestoreKey?: string | number;

  onColumnResize?: (key: string, widthPx: number) => void;
  columnWidths?: Record<string, number>;
  /** Keep each pixel width; never redistribute it to fit the viewport. */
  freeColumnWidths?: boolean;

  footerRow?: TableFooterRow;

  /** ===== Export integrado ===== */
  exportOptions?: TableExportOptions<T>;
};

SimpleTable<T>({
  columns,
  data,
  loading = false,
  emptyMessage = "Sem resultados",

  wrapperClassName,
  tableClassName = `w-full text-left ${tableStyles.table}`,
  ariaLabel,

  headerWrapperClassName = tableStyles.header,
  headerRowClassName,
  headerCellClassName = tableStyles.headerCell,

  bodyClassName,
  rowBaseClassName = tableStyles.row,
  cellBaseClassName,

  stickyHeader = false,
  getRowKey = (_r, i) => i,
  onRowClick,
  onRowDoubleClick,
  onRowKeyDown,
  rowClassName = tableRowAppearance,
  rowTabIndex,
  rowAriaSelected,
  rowDetail,

  // sorting
  defaultSort,
  sortState,
  onSortChange,
  disableLocalSort = false,
  pagination,
  virtualRows,
  virtualizeLocalRows,
  initialScrollTop = 0,
  onScrollTopChange,
  scrollRestoreKey,

  // resize
  onColumnResize,
  columnWidths,
  freeColumnWidths = false,

  footerRow,

  // export
  exportOptions,
}: Props<T>)
```

### Tabela local com vazio, carga e falha

[Exemplo executável com estado e imports reais](../../../apps/web/test/components/table.example.tsx) · Export: `TableExample`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.

```tsx
import { useState } from "react";
import SimpleTable, {
  type Column,
} from "../../src/components/table/SimpleTable";

type Row = { id: number; name: string };
const columns: Column<Row>[] = [
  { key: "name", field: "name", header: "Nome sintético", sortable: true },
];
const rows: Row[] = [
  { id: 1, name: "Beta" },
  { id: 2, name: "Alfa" },
];
type State = "empty" | "loading" | "failure" | "ready";

export function TableExample() {
  const [state, setState] = useState<State>("empty");
  const [selected, setSelected] = useState("");
  return (
    <section>
      <div className="flex gap-2">
        <button type="button" onClick={() => setState("loading")}>
          Carregar tabela
        </button>
        <button type="button" onClick={() => setState("failure")}>
          Simular falha
        </button>
        <button type="button" onClick={() => setState("ready")}>
          Mostrar linhas
        </button>
        <button type="button" onClick={() => setState("empty")}>
          Limpar linhas
        </button>
      </div>
      {/* A busca e o erro são do consumidor; SimpleTable não consulta a API. */}
      <SimpleTable
        columns={columns}
        data={state === "ready" ? rows : []}
        loading={state === "loading"}
        emptyMessage={
          state === "failure" ? (
            <span role="alert">Consulta sintética indisponível</span>
          ) : (
            "Nenhuma linha sintética"
          )
        }
        getRowKey={(row) => row.id}
        onRowClick={(row) => setSelected(row.name)}
        exportOptions={{ enabled: true, filename: "tabela-sintetica" }}
      />
      <output aria-label="Linha escolhida">{selected}</output>
    </section>
  );
}
```

## TableCard

Contêiner visual compartilhado para tabelas.

[Fonte](../../../apps/web/src/components/table/TableCard.tsx) · Exports: `TableCard` · Responsável: **Web** · Escopo: **shared**.

Use com SimpleTable e toolbar da feature para manter espaçamento e bordas.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props<T> = {
  data: T[];
  columns: Column<T>[];
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;
  error?: string | null;

  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (next: number) => void;

  emptyMessage?: string;
  tableClassName?: string;
  className?: string;

  // repasses opcionais do SimpleTable (se você usa em outras telas também)
  stickyHeader?: boolean;
  getRowKey?: (row: T, idx: number) => React.Key;
  onRowDoubleClick?: (row: T, idx: number) => void;
  rowClassName?: (row: T, idx: number) => string;
};

TableCard<T>({
  data,
  columns,
  total,
  page,
  pageSize,
  loading,
  error,
  onPageChange,
  onPageSizeChange,
  emptyMessage = "Nenhum registro encontrado.",
  tableClassName,
  className = "",
  stickyHeader,
  getRowKey,
  onRowDoubleClick,
  rowClassName,
}: Props<T>)
```

## TableColumnFilterButton

Acionador de filtro de cabeçalho de tabela.

[Fonte](../../../apps/web/src/components/table/TableColumnFilterButton.tsx) · Exports: `TableColumnFilterButton` · Responsável: **Web** · Escopo: **shared**.

Mantenha separado do alvo de ordenação e forneça rótulo compreensível.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
TableColumnFilterButton({
  label,
  active = false,
  disabled = false,
  expanded,
  popup = "dialog",
  onClick,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  popup?: "dialog" | "listbox";
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
})
```

## ExportToExcelButton

Botão de exportação Excel do fluxo legado.

[Fonte](../../../apps/web/src/components/table/exportTableToExcel/ExportToExcelButton.tsx) · Exports: `ExportToExcelButton` · Responsável: **Web** · Escopo: **shared**.

Preserve consumidores existentes; em novas tabelas avalie primeiro ExportButtons e as opções do SimpleTable.

Acessibilidade: Verificar nome acessível, foco, teclado e contraste na tela consumidora. O catálogo descreve a implementação existente e não certifica conformidade.

Estados a verificar: Conferir valor vazio, preenchido e indisponibilidade de interação no consumidor.
