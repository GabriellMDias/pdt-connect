# Componentes: pdt-display

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [DisplayPlayer](#displayplayer)
- [ProductFooterMarquee](#productfootermarquee)
- [ProductView](#productview)
- [DisplayUpdateCoordinator](#displayupdatecoordinator)
- [DisplayUpdateModal, DisplayUpdateProgress](#displayupdatemodal)

## DisplayPlayer

Player de mídia e programação da TV.

[Fonte](../../../apps/pdt-display/src/player/DisplayPlayer.tsx) · Exports: `DisplayPlayer` · Responsável: **PDT Display** · Escopo: **application**.

Use com o manifesto/cache existentes; preserve continuidade durante download e falha de rede.

Acessibilidade: Verificar foco e navegação por controle remoto em Android TV, legibilidade à distância e orientação. O player é dirigido pela programação, sem controles de formulário.

Estados a verificar: Sem conteúdo válido, reprodução/atualização em andamento e falha transitória conforme responsabilidade do componente.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = {
  displayId: string;
  credential: LinkedDisplayCredential;
  configuration: DisplayConfiguration;
  connection: "checking" | "online" | "offline";
};

DisplayPlayer({
  displayId,
  credential,
  configuration,
  connection,
}: Props)
```

## ProductFooterMarquee

Rodapé animado da composição de produtos.

[Fonte](../../../apps/pdt-display/src/products/ProductFooterMarquee.tsx) · Exports: `ProductFooterMarquee` · Responsável: **PDT Display** · Escopo: **application**.

Preserve legibilidade na resolução/orientação da TV e considere movimento prolongado.

Acessibilidade: Verificar foco e navegação por controle remoto em Android TV, legibilidade à distância e orientação. O player é dirigido pela programação, sem controles de formulário.

Estados a verificar: Sem conteúdo válido, reprodução/atualização em andamento e falha transitória conforme responsabilidade do componente.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type TextMeasurement = {
  text: string;
  width: number;
};

ProductFooterMarquee({
  color,
  text,
}: {
  color: string;
  text: string;
})
```

## ProductView

Composição de páginas de produtos com preços e destaques.

[Fonte](../../../apps/pdt-display/src/products/ProductView.tsx) · Exports: `ProductView` · Responsável: **PDT Display** · Escopo: **application**.

Use snapshot ativo validado; não fazer consulta ERP diretamente pelo componente.

Acessibilidade: Verificar foco e navegação por controle remoto em Android TV, legibilidade à distância e orientação. O player é dirigido pela programação, sem controles de formulário.

Estados a verificar: Sem conteúdo válido, reprodução/atualização em andamento e falha transitória conforme responsabilidade do componente.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type ActiveProductView = ReturnType<typeof useActiveProductView>;

ProductView({
  configuration,
  weather,
  products,
}: {
  configuration: DisplayConfiguration;
  weather: DisplayWeatherState;
  products: ActiveProductView;
})
```

## DisplayUpdateCoordinator

Coordena a apresentação do fluxo de atualização Android.

[Fonte](../../../apps/pdt-display/src/update/DisplayUpdateCoordinator.tsx) · Exports: `DisplayUpdateCoordinator` · Responsável: **PDT Display** · Escopo: **application**.

Integra serviços e modal; não iniciar download/publicação a partir de exemplos de documentação.

Acessibilidade: Verificar foco e navegação por controle remoto em Android TV, legibilidade à distância e orientação. O player é dirigido pela programação, sem controles de formulário.

Estados a verificar: Sem conteúdo válido, reprodução/atualização em andamento e falha transitória conforme responsabilidade do componente.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type CoordinatorState = {
  phase: DisplayUpdaterPhase;
  release: DisplayReleaseMetadata | null;
  downloaded: DownloadedDisplayApk | null;
  visible: boolean;
  progress: number;
  error: string | null;
};

DisplayUpdateCoordinator({
  credential,
}: {
  credential: LinkedDisplayCredential | null;
})
```

## DisplayUpdateModal

Interface de atualização e indicador DisplayUpdateProgress.

[Fonte](../../../apps/pdt-display/src/update/DisplayUpdateModal.tsx) · Exports: `DisplayUpdateModal`, `DisplayUpdateProgress` · Responsável: **PDT Display** · Escopo: **application**.

Preserve foco de controle remoto, progresso e apresentação de falha da atualização.

Acessibilidade: Verificar foco e navegação por controle remoto em Android TV, legibilidade à distância e orientação. O player é dirigido pela programação, sem controles de formulário.

Estados a verificar: Sem conteúdo válido, reprodução/atualização em andamento e falha transitória conforme responsabilidade do componente.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type DisplayUpdateModalPhase =
  | "AVAILABLE"
  | "READY"
  | "ERROR"
  | "PERMISSION";

type Props = {
  visible: boolean;
  phase: DisplayUpdateModalPhase;
  installed: InstalledDisplayVersion | null;
  release: DisplayReleaseMetadata | null;
  error: string | null;
  onLater: () => void;
  onDownload: () => void;
  onInstall: () => void;
  onOpenPermission: () => void;
};

DisplayUpdateModal(props: Props)

DisplayUpdateProgress({ progress }: { progress: number })
```
