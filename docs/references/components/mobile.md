# Componentes: mobile

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [ExternalLink](#externallink)
- [HapticTab](#haptictab)
- [HelloWave](#hellowave)
- [ParallaxScrollView](#parallaxscrollview)
- [ThemedText](#themedtext)
- [ThemedView](#themedview)
- [Collapsible](#collapsible)
- [IconSymbol](#iconsymbol)
- [IconSymbol](#iconsymbol)
- [Badge](#badge)
- [Button](#button)
- [Card](#card)
- [Input](#input)
- [Screen](#screen)
- [Select](#select)
- [FeatureScreenLayout](#featurescreenlayout)
- [OperationalEntryCardShell](#operationalentrycardshell)
- [OperationalFab](#operationalfab)
- [OperationalModalShell](#operationalmodalshell)
- [OperationalSelectModal](#operationalselectmodal)
- [SwipeDeleteCard](#swipedeletecard)
- [TransmissionHeader](#transmissionheader)
- [TransmissionStatusBadge](#transmissionstatusbadge)
- [TransmissionStatusChip](#transmissionstatuschip)
- [ProductBarcodeScannerScreen](#productbarcodescannerscreen)
- [ProductLookupField](#productlookupfield)
- [QuantityInput](#quantityinput)
- [MovementListItem](#movementlistitem)
- [MovementMetricField](#movementmetricfield)
- [MovementReasonModal](#movementreasonmodal)
- [MovementTypeToggle](#movementtypetoggle)

## ExternalLink

Link externo herdado do scaffold Expo.

[Fonte](../../../apps/mobile/components/external-link.tsx) · Exports: `ExternalLink` · Responsável: **PDT Mobile** · Escopo: **legacy-scaffold**.

Mantido por compatibilidade; abre navegador no nativo. Para novos fluxos use a navegação efetiva da feature.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = Omit<ComponentProps<typeof Link>, 'href'> & { href: Href & string };

ExternalLink({ href, ...rest }: Props)
```

## HapticTab

Tab com feedback tátil herdada do scaffold.

[Fonte](../../../apps/mobile/components/haptic-tab.tsx) · Exports: `HapticTab` · Responsável: **PDT Mobile** · Escopo: **legacy-scaffold**.

Uso do scaffold; não representa o padrão atual das telas operacionais.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
HapticTab(props: BottomTabBarButtonProps)
```

## HelloWave

Animação ilustrativa herdada do scaffold.

[Fonte](../../../apps/mobile/components/hello-wave.tsx) · Exports: `HelloWave` · Responsável: **PDT Mobile** · Escopo: **legacy-scaffold**.

Não usar como componente de negócio; permanece enquanto houver consumidor.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
HelloWave()
```

## ParallaxScrollView

Scroll ilustrativo com paralaxe herdado do scaffold.

[Fonte](../../../apps/mobile/components/parallax-scroll-view.tsx) · Exports: `ParallaxScrollView` · Responsável: **PDT Mobile** · Escopo: **legacy-scaffold**.

Não é a estrutura canônica dos formulários operacionais.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type Props = PropsWithChildren<{
  headerImage: ReactElement;
  headerBackgroundColor: { dark: string; light: string };
}>;

ParallaxScrollView({
  children,
  headerImage,
  headerBackgroundColor,
}: Props)
```

## ThemedText

Texto com tema herdado do scaffold.

[Fonte](../../../apps/mobile/components/themed-text.tsx) · Exports: `ThemedText` · Responsável: **PDT Mobile** · Escopo: **legacy-scaffold**.

Preferir tokens/provedor em src/theme para novas telas operacionais; não remover sem buscar consumidores.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type ThemedTextProps = TextProps & {
  lightColor?: string;
  darkColor?: string;
  type?: 'default' | 'title' | 'defaultSemiBold' | 'subtitle' | 'link';
};

ThemedText({
  style,
  lightColor,
  darkColor,
  type = 'default',
  ...rest
}: ThemedTextProps)
```

## ThemedView

View com tema herdada do scaffold.

[Fonte](../../../apps/mobile/components/themed-view.tsx) · Exports: `ThemedView` · Responsável: **PDT Mobile** · Escopo: **legacy-scaffold**.

Mesma ressalva de ThemedText; coexistência não autoriza uma migração visual automática.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
};

ThemedView({ style, lightColor, darkColor, ...otherProps }: ThemedViewProps)
```

## Collapsible

Grupo expansível herdado do scaffold.

[Fonte](../../../apps/mobile/components/ui/collapsible.tsx) · Exports: `Collapsible` · Responsável: **PDT Mobile** · Escopo: **legacy-scaffold**.

Verifique consumidor, foco e indicação de expansão antes de reutilizar.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
Collapsible({ children, title }: PropsWithChildren & { title: string })
```

## IconSymbol

Implementação iOS do ícone do scaffold.

[Fonte](../../../apps/mobile/components/ui/icon-symbol.ios.tsx) · Exports: `IconSymbol` · Responsável: **PDT Mobile** · Escopo: **legacy-scaffold**.

Arquivo selecionado pela plataforma; manter paridade com o fallback quando houver consumidor.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
IconSymbol({
  name,
  size = 24,
  color,
  style,
  weight = 'regular',
}: {
  name: SymbolViewProps['name'];
  size?: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  weight?: SymbolWeight;
})
```

## IconSymbol

Fallback de ícone do scaffold.

[Fonte](../../../apps/mobile/components/ui/icon-symbol.tsx) · Exports: `IconSymbol` · Responsável: **PDT Mobile** · Escopo: **legacy-scaffold**.

Não confundir com o sistema de ícones das rotinas operacionais.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type IconMapping = Record<SymbolViewProps['name'], ComponentProps<typeof MaterialIcons>['name']>;

type IconSymbolName = keyof typeof MAPPING;

IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: string | OpaqueColorValue;
  style?: StyleProp<TextStyle>;
  weight?: SymbolWeight;
})
```

## Badge

Marcador semântico com tokens do tema.

[Fonte](../../../apps/mobile/src/components/ui/Badge.tsx) · Exports: `Badge` · Responsável: **PDT Mobile** · Escopo: **shared**.

Use texto e variante para estados, sem depender apenas da cor.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type BadgeVariant = 'neutral' | 'success' | 'info' | 'warning' | 'error' | 'accent';

export type BadgeProps = {
  children: ReactNode;
  variant?: BadgeVariant;
  style?: StyleProp<ViewStyle>;
};

Badge({ children, variant = 'neutral', style }: BadgeProps)
```

## Button

Ação por toque com variantes, tamanhos, slots e loading.

[Fonte](../../../apps/mobile/src/components/ui/Button.tsx) · Exports: `Button` · Responsável: **PDT Mobile** · Escopo: **shared**.

Use loading para operação pendente e onPress do fluxo existente; segue PressableProps.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'warning';

type ButtonSize = 'sm' | 'md' | 'lg';

type VariantStyles = {
  container: ViewStyle;
  label: TextStyle;
  pressed?: ViewStyle;
};

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  children?: ReactNode;
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  loading?: boolean;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
};

Button({
  children,
  label,
  variant = 'primary',
  size = 'md',
  block = false,
  loading = false,
  disabled,
  leftSlot,
  rightSlot,
  style,
  labelStyle,
  ...pressableProps
}: ButtonProps)
```

### Ação operacional

Exemplo estático; callbacks e estado são fornecidos pelo consumidor.

```tsx
<Button label="Confirmar" loading={salvando} onPress={confirmar} />
```

## Card

Contêiner visual de conteúdo com tokens do tema.

[Fonte](../../../apps/mobile/src/components/ui/Card.tsx) · Exports: `Card` · Responsável: **PDT Mobile** · Escopo: **shared**.

Reaproveite para agrupamentos; conteúdo e ações ficam com a tela.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type CardVariant = 'default' | 'muted' | 'accent';

export type CardProps = PropsWithChildren<{
  variant?: CardVariant;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}>;

Card({ children, variant = 'default', padded = true, style }: CardProps)
```

## Input

TextInput com ref, slots e mensagens de ajuda/erro.

[Fonte](../../../apps/mobile/src/components/ui/Input.tsx) · Exports: `Input` · Responsável: **PDT Mobile** · Escopo: **shared**.

Preserve teclado, ref e atributos nativos; label visual não substitui nome acessível.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type InputProps = Omit<TextInputProps, 'style'> & {
  label?: string;
  helperText?: string;
  errorText?: string;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};
```

## Screen

Contêiner de tela com layout e tema compartilhados.

[Fonte](../../../apps/mobile/src/components/ui/Screen.tsx) · Exports: `Screen` · Responsável: **PDT Mobile** · Escopo: **shared**.

Use para compor telas, respeitando tratamento de insets/rolagem já presente na feature.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type ScreenProps = PropsWithChildren<{
  scrollable?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: ScrollViewProps['keyboardShouldPersistTaps'];
  keyboardDismissMode?: ScrollViewProps['keyboardDismissMode'];
}>;

Screen({
  children,
  scrollable = false,
  padded = true,
  style,
  contentContainerStyle,
  keyboardShouldPersistTaps = 'handled',
  keyboardDismissMode = 'on-drag',
}: ScreenProps)
```

## Select

Seletor com modal, busca opcional e lista de opções.

[Fonte](../../../apps/mobile/src/components/ui/Select.tsx) · Exports: `Select` · Responsável: **PDT Mobile** · Escopo: **shared**.

Controlado por value/onChange; use hostVisible em diálogos e valores estáveis das opções.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type SelectOption<T extends string | number> = {
  value: T;
  label: string;
  description?: string | null;
  searchText?: string | null;
};

type SelectProps<T extends string | number> = {
  label?: string;
  placeholder?: string;
  helper?: string | null;
  emptyMessage?: string;
  options: readonly SelectOption<T>[];
  value: T | null;
  disabled?: boolean;
  maxDropdownHeight?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  searchQueryCandidates?: (query: string) => readonly string[];
  hostVisible?: boolean;
  autoOpenToken?: number;
  onChange: (value: T) => void;
};

Select<T extends string | number>({
  label,
  placeholder = 'Selecionar',
  helper,
  emptyMessage = 'Nenhuma opção disponível.',
  options,
  value,
  disabled = false,
  maxDropdownHeight = 280,
  searchable = false,
  searchPlaceholder = 'Pesquisar...',
  searchQueryCandidates,
  hostVisible = true,
  autoOpenToken,
  onChange,
}: SelectProps<T>)
```

### Seleção controlada

Exemplo estático; callbacks e estado são fornecidos pelo consumidor.

```tsx
<Select label="Loja" options={[{ value: 1, label: "Loja exemplo" }]} value={loja} onChange={setLoja} />
```

## FeatureScreenLayout

Composição compartilhada das telas operacionais.

[Fonte](../../../apps/mobile/src/features/shared/components/feature-screen-layout.tsx) · Exports: `FeatureScreenLayout` · Responsável: **PDT Mobile** · Escopo: **shared**.

Reuse cabeçalho, conteúdo e tratamento de teclado da implementação.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type FeatureScreenLayoutProps = PropsWithChildren<{
  title: string;
  onBackPress: () => void;
  scrollable?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: ScrollViewProps['keyboardShouldPersistTaps'];
  keyboardDismissMode?: ScrollViewProps['keyboardDismissMode'];
}>;

FeatureScreenLayout({
  children,
  title,
  onBackPress,
  scrollable = false,
  padded = true,
  style,
  contentContainerStyle,
  keyboardShouldPersistTaps = 'handled',
  keyboardDismissMode = 'on-drag',
}: FeatureScreenLayoutProps)
```

## OperationalEntryCardShell

Estrutura de cartão de lançamento operacional.

[Fonte](../../../apps/mobile/src/features/shared/operational-entry/components/operational-entry-card-shell.tsx) · Exports: `OperationalEntryCardShell` · Responsável: **PDT Mobile** · Escopo: **shared**.

O conteúdo e as regras do lançamento pertencem à rotina consumidora.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type OperationalEntryCardShellProps<TEntry extends TransmissionBadgeEntry> = {
  entry: TEntry;
  deleteTitle: string;
  deleteHelper: string;
  deleteDisabled?: boolean;
  onDelete: (entry: TEntry) => void;
  children: ReactNode;
};

OperationalEntryCardShell<TEntry extends TransmissionBadgeEntry>({
  entry,
  deleteTitle,
  deleteHelper,
  deleteDisabled,
  onDelete,
  children,
}: OperationalEntryCardShellProps<TEntry>)
```

## OperationalFab

Ação flutuante de inclusão nas rotinas operacionais.

[Fonte](../../../apps/mobile/src/features/shared/operational-entry/components/operational-fab.tsx) · Exports: `OperationalFab` · Responsável: **PDT Mobile** · Escopo: **shared**.

Mantenha posição, estado desabilitado e nome da ação consistentes no coletor.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
OperationalFab({ onPress }: { onPress: () => void })
```

## OperationalModalShell

Estrutura modal das operações do coletor.

[Fonte](../../../apps/mobile/src/features/shared/operational-entry/components/operational-modal-shell.tsx) · Exports: `OperationalModalShell` · Responsável: **PDT Mobile** · Escopo: **shared**.

Preserve cabeçalho, fechamento e acomodação do conteúdo/teclado.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type OperationalModalShellProps = {
  visible: boolean;
  eyebrow: string;
  title: string;
  subtitle?: string | null;
  onClose: () => void;
  children: ReactNode;
};

OperationalModalShell({
  visible,
  eyebrow,
  title,
  subtitle,
  onClose,
  children,
}: OperationalModalShellProps)
```

## OperationalSelectModal

Modal de seleção com confirmação explícita.

[Fonte](../../../apps/mobile/src/features/shared/operational-entry/components/operational-select-modal.tsx) · Exports: `OperationalSelectModal` · Responsável: **PDT Mobile** · Escopo: **shared**.

Passe visible/value/options/onChange/onClose/onConfirm; a seleção intermediária não confirma a operação.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type OperationalSelectModalProps<T extends string | number> = {
  visible: boolean;
  eyebrow: string;
  title: string;
  subtitle: string;
  selectLabel: string;
  selectPlaceholder: string;
  emptyMessage: string;
  options: readonly SelectOption<T>[];
  value: T | null;
  confirmLabel?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  onChange: (value: T) => void;
  onClose: () => void;
  onConfirm: () => void;
};

OperationalSelectModal<T extends string | number>({
  visible,
  eyebrow,
  title,
  subtitle,
  selectLabel,
  selectPlaceholder,
  emptyMessage,
  options,
  value,
  confirmLabel = 'OK',
  searchable = false,
  searchPlaceholder = 'Pesquisar...',
  onChange,
  onClose,
  onConfirm,
}: OperationalSelectModalProps<T>)
```

## SwipeDeleteCard

Cartão com gesto de remoção de lançamento.

[Fonte](../../../apps/mobile/src/features/shared/operational-entry/components/swipe-delete-card.tsx) · Exports: `SwipeDeleteCard` · Responsável: **PDT Mobile** · Escopo: **shared**.

O consumidor confirma/aplica a remoção. Testar gesto no aparelho e alternativa acessível na tela.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type SwipeDeleteCardProps = {
  deleteTitle: string;
  deleteHelper: string;
  onDelete: () => void;
  disabled?: boolean;
  children: ReactNode;
};

SwipeDeleteCard({
  deleteTitle,
  deleteHelper,
  onDelete,
  disabled = false,
  children,
}: SwipeDeleteCardProps)
```

## TransmissionHeader

Cabeçalho de acompanhamento da transmissão operacional.

[Fonte](../../../apps/mobile/src/features/shared/operational-entry/components/transmission-header.tsx) · Exports: `TransmissionHeader` · Responsável: **PDT Mobile** · Escopo: **shared**.

Use os contadores e ações do coordenador persistente; não derive sucesso apenas de conectividade.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type TransmissionHeaderProps = {
  lastSyncedAt: string | null;
  lastSyncedLabel?: string;
  notSyncedLabel?: string;
  currentStoreLabel: string;
  transmitButtonLabel?: string;
  transmitButtonDisabled?: boolean;
  transmitButtonLoading?: boolean;
  exportButtonDisabled?: boolean;
  exportButtonLoading?: boolean;
  onTransmit: () => void;
  onExport?: (() => void) | null;
};

TransmissionHeader({
  lastSyncedAt,
  lastSyncedLabel = 'Última sincronização:',
  notSyncedLabel = 'Não sincronizado',
  currentStoreLabel,
  transmitButtonLabel = 'Transmitir',
  transmitButtonDisabled = false,
  transmitButtonLoading = false,
  exportButtonDisabled = false,
  exportButtonLoading = false,
  onTransmit,
  onExport = null,
}: TransmissionHeaderProps)
```

## TransmissionStatusBadge

Badge de estado de transmissão.

[Fonte](../../../apps/mobile/src/features/shared/operational-entry/components/transmission-status-badge.tsx) · Exports: `TransmissionStatusBadge` · Responsável: **PDT Mobile** · Escopo: **shared**.

Mapeie o estado real do lançamento/job e preserve mensagens compreensíveis.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type TransmissionBadgeEntry = {
  syncStatus: 'pending' | 'sending' | 'sent' | 'error_temporary' | 'error_permanent';
  serverAckStatus?: string | null;
};

TransmissionStatusBadge({ entry }: { entry: TransmissionBadgeEntry })
```

## TransmissionStatusChip

Chip compacto do estado de transmissão.

[Fonte](../../../apps/mobile/src/features/shared/operational-entry/components/transmission-status-chip.tsx) · Exports: `TransmissionStatusChip` · Responsável: **PDT Mobile** · Escopo: **shared**.

Reuse o estado persistido do domínio e mantenha distinção entre pendente, enviado e falha.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type TransmissionStatusChipProps = {
  status: TransmissionBadgeEntry['syncStatus'];
  serverAckStatus?: string | null;
};

TransmissionStatusChip({
  status,
  serverAckStatus,
}: TransmissionStatusChipProps)
```

## ProductBarcodeScannerScreen

Tela compartilhada de leitura de código de barras.

[Fonte](../../../apps/mobile/src/features/shared/products/components/product-barcode-scanner-screen.tsx) · Exports: `ProductBarcodeScannerScreen` · Responsável: **PDT Mobile** · Escopo: **shared**.

Preserve permissão de câmera, prevenção de leitura repetida e retorno ao fluxo chamador.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type ProductBarcodeScannerScreenProps = {
  storeId: number | null;
  contextKey: string;
  title?: string;
  description?: string;
};

ProductBarcodeScannerScreen({
  storeId,
  contextKey,
  title = 'Ler código de barras',
  description = 'Aponte a câmera para o código de barras do produto.',
}: ProductBarcodeScannerScreenProps)
```

## ProductLookupField

Pesquisa e seleção operacional de produto.

[Fonte](../../../apps/mobile/src/features/shared/products/components/product-lookup-field.tsx) · Exports: `ProductLookupField` · Responsável: **PDT Mobile** · Escopo: **shared**.

Reuse catálogo/repositórios e contexto da loja; mantenha scanner e digitação no mesmo contrato.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type ProductLookupFieldProps = {
  value: string;
  suggestions: LocalCatalogProduct[];
  selectedProductId?: number | null;
  suggestionsVisible?: boolean;
  label?: string;
  helper?: string;
  placeholder?: string;
  onChangeText: (value: string) => void;
  onSubmitEditing: () => void;
  onSelectProduct: (product: LocalCatalogProduct) => void;
  onCameraPress: () => void;
  onClear: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onPressIn?: () => void;
};
```

## QuantityInput

Entrada de quantidade com regras operacionais compartilhadas.

[Fonte](../../../apps/mobile/src/features/shared/quantity-input/quantity-input.tsx) · Exports: `QuantityInput` · Responsável: **PDT Mobile** · Escopo: **shared**.

Preserve escala decimal, conversão e callbacks; não trocar por TextInput sem revisar a rotina.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
export type QuantityInputProps = {
  label: string;
  value: string;
  onValueChange: (canonicalValue: string) => void;
  allowDecimal: boolean;
  decimalScale: number;
  autoDecimalShift: boolean;
  maxIntegerDigits?: number;
  disabled?: boolean;
  error?: string | null;
  inputRef?: RefObject<TextInput | null>;
  onFocus?: () => void;
  onSubmitEditing?: () => void;
  testID?: string;
};

QuantityInput({
  label,
  value,
  onValueChange,
  allowDecimal,
  decimalScale,
  autoDecimalShift,
  maxIntegerDigits = DEFAULT_QUANTITY_MAX_INTEGER_DIGITS,
  disabled = false,
  error,
  inputRef,
  onFocus,
  onSubmitEditing,
  testID,
}: QuantityInputProps)
```

## MovementListItem

Apresentação de um movimento de estoque.

[Fonte](../../../apps/mobile/src/features/shared/stock-movement/components/movement-list-item.tsx) · Exports: `MovementListItem` · Responsável: **PDT Mobile** · Escopo: **shared**.

Mostre os valores e ações do lançamento; regras de criação/estorno ficam no domínio.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type MovementListEntry = TransmissionBadgeEntry & {
  reasonDescription: string;
  productId: number;
  productDescription: string;
  barcode: string | null;
  signedQuantity: number;
  totalQuantity: number;
  lastErrorMessage: string | null;
  movementDate?: string;
  observation?: string;
};

type MovementListItemProps<TEntry extends MovementListEntry> = {
  entry: TEntry;
  reasonLabel: string;
  deleteTitle?: string;
  deleteHelper?: string;
  deleteDisabled?: boolean;
  onRemove: (entry: TEntry) => void;
};

MovementListItem<TEntry extends MovementListEntry>({
  entry,
  reasonLabel,
  deleteTitle = 'Excluir lançamento',
  deleteHelper = 'Deslize para a direita para remover este lançamento.',
  deleteDisabled,
  onRemove,
}: MovementListItemProps<TEntry>)
```

## MovementMetricField

Métrica compacta do movimento operacional.

[Fonte](../../../apps/mobile/src/features/shared/stock-movement/components/movement-metric-field.tsx) · Exports: `MovementMetricField` · Responsável: **PDT Mobile** · Escopo: **shared**.

Use rótulo e unidade do domínio, com tokens de tema.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type MovementMetricFieldProps = {
  label: string;
  value: string;
  editable?: boolean;
  keyboardType?: KeyboardTypeOptions;
  onChangeText?: (value: string) => void;
  onFocus?: () => void;
  onSubmitEditing?: () => void;
  inputRef?: RefObject<TextInput | null>;
  error?: string | null;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

MovementMetricField({
  label,
  value,
  editable = true,
  keyboardType = 'number-pad',
  onChangeText,
  onFocus,
  onSubmitEditing,
  inputRef,
  error,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: MovementMetricFieldProps)
```

## MovementReasonModal

Seleção do motivo do movimento.

[Fonte](../../../apps/mobile/src/features/shared/stock-movement/components/movement-reason-modal.tsx) · Exports: `MovementReasonModal` · Responsável: **PDT Mobile** · Escopo: **shared**.

Use motivos sincronizados da rotina, sem misturar quebra, perda, troca e consumo.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type MovementReasonOption = {
  id: number;
  description: string;
};

type MovementReasonModalProps = {
  visible: boolean;
  reasons: readonly MovementReasonOption[];
  selectedReasonId: number | null;
  eyebrow: string;
  title: string;
  subtitle: string;
  selectLabel: string;
  selectPlaceholder: string;
  emptyMessage: string;
  confirmLabel?: string;
  onSelectReason: (reasonId: number) => void;
  onClose: () => void;
  onConfirm: () => void;
};

MovementReasonModal({
  visible,
  reasons,
  selectedReasonId,
  eyebrow,
  title,
  subtitle,
  selectLabel,
  selectPlaceholder,
  emptyMessage,
  confirmLabel = 'OK',
  onSelectReason,
  onClose,
  onConfirm,
}: MovementReasonModalProps)
```

## MovementTypeToggle

Alternância de inclusão/remoção do movimento.

[Fonte](../../../apps/mobile/src/features/shared/stock-movement/components/movement-type-toggle.tsx) · Exports: `MovementTypeToggle` · Responsável: **PDT Mobile** · Escopo: **shared**.

Preserve os valores do contrato e as permissões da rotina.

Acessibilidade: Testar rótulos e foco com leitor de tela no aparelho. Controles base repassam atributos nativos; tamanhos e contraste seguem src/theme. Nenhuma certificação é inferida pela documentação.

Estados a verificar: Revisar conteúdo vazio, teclado, toque e estado desabilitado/carregando quando oferecido pelo contrato.

### Tipos e assinatura da fonte

Tipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.

```tsx
type MovementTypeToggleProps = {
  value: StockMovementType;
  onChange: (value: StockMovementType) => void;
  addLabel?: string;
  removeLabel?: string;
};

MovementTypeToggle({
  value,
  onChange,
  addLabel = 'Adicionar',
  removeLabel = 'Remover',
}: MovementTypeToggleProps)
```
