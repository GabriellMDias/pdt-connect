import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import { useDisplayConnection } from "./src/display/use-display-connection";
import type { DisplayConnectionState, DisplayTheme } from "./src/display/types";
import { DisplayPlayer } from "./src/player/DisplayPlayer";
import { colors } from "./src/theme";
import { DisplayUpdateCoordinator } from "./src/update/DisplayUpdateCoordinator";

const THEME_LABELS: Record<DisplayTheme, string> = {
  DEFAULT: "Padrão",
  BAKERY: "Padaria",
  ROTISSERIE: "Rotisseria",
  PRODUCE: "FLV",
  BUTCHERY: "Açougue",
};

function BrandHeader({ status }: { status: DisplayConnectionState }) {
  const offline =
    (status.kind === "pairing" && status.offline) ||
    (status.kind === "connecting" && status.offline) ||
    (status.kind === "linked" && status.connection === "offline");
  const online = status.kind === "linked" && status.connection === "online";
  const label = offline ? "RECONECTANDO" : online ? "ONLINE" : "CONECTANDO";

  return (
    <View style={styles.topbar}>
      <View style={styles.brand}>
        <Image
          source={require("./assets/tv-icon.png")}
          style={styles.brandLogo}
          resizeMode="contain"
        />
        <View style={styles.wordmark}>
          <Text style={styles.wordmarkText}>PDT CONNECT</Text>
          <Text style={styles.wordmarkProduct}>DISPLAY</Text>
        </View>
      </View>

      <View style={styles.connectionBadge}>
        <View
          style={[
            styles.connectionDot,
            offline
              ? styles.connectionDotOffline
              : online
                ? styles.connectionDotOnline
                : styles.connectionDotChecking,
          ]}
        />
        <Text style={styles.connectionText}>{label}</Text>
      </View>
    </View>
  );
}

function ConnectingScreen({
  state,
  compact,
}: {
  state: Extract<DisplayConnectionState, { kind: "starting" | "connecting" }>;
  compact: boolean;
}) {
  const offline = state.kind === "connecting" && state.offline;

  return (
    <View style={styles.centeredContent}>
      <View style={[styles.messageCard, compact && styles.messageCardCompact]}>
        <ActivityIndicator
          size={compact ? "large" : 64}
          color={offline ? colors.status.warning : colors.brand.secondary}
        />
        <Text
          style={[styles.messageTitle, compact && styles.messageTitleCompact]}
        >
          {offline ? "Conexão indisponível" : "Preparando o Display"}
        </Text>
        <Text
          style={[styles.messageText, compact && styles.messageTextCompact]}
        >
          {state.message}
        </Text>
        <Text style={styles.automaticRetryText}>
          Nenhuma ação é necessária. A tentativa é automática.
        </Text>
      </View>
    </View>
  );
}

function PairingScreen({
  state,
  compact,
}: {
  state: Extract<DisplayConnectionState, { kind: "pairing" }>;
  compact: boolean;
}) {
  const expiresAt = new Date(state.session.expiresAt).toLocaleTimeString(
    "pt-BR",
    {
      hour: "2-digit",
      minute: "2-digit",
    },
  );

  return (
    <View
      style={[styles.pairingContent, compact && styles.pairingContentCompact]}
    >
      <View style={styles.pairingCopy}>
        <Text style={styles.eyebrow}>PRIMEIRO ACESSO</Text>
        <Text
          style={[styles.pairingTitle, compact && styles.pairingTitleCompact]}
        >
          Vincule esta televisão ao PDT Connect.
        </Text>
        <Text
          style={[
            styles.pairingInstructions,
            compact && styles.pairingInstructionsCompact,
          ]}
        >
          No computador, acesse o PDT Connect Web, abra a área Displays e
          escolha “Vincular Display”. Depois, informe o código ao lado.
        </Text>

        <View style={styles.waitingRow}>
          <ActivityIndicator
            size="small"
            color={
              state.offline ? colors.status.warning : colors.status.success
            }
          />
          <Text style={styles.waitingText}>{state.message}</Text>
        </View>
      </View>

      <View style={[styles.codeCard, compact && styles.codeCardCompact]}>
        <Text style={styles.codeLabel}>CÓDIGO DE VINCULAÇÃO</Text>
        <Text
          selectable={false}
          accessibilityLabel={`Código de vinculação ${state.session.pairingCode}`}
          style={[styles.pairingCode, compact && styles.pairingCodeCompact]}
        >
          {state.session.pairingCode}
        </Text>
        <View style={styles.codeDivider} />
        <Text style={styles.codeExpiration}>
          Código temporário · válido até {expiresAt}
        </Text>
      </View>
    </View>
  );
}

function LinkedScreen({
  state,
  compact,
}: {
  state: Extract<DisplayConnectionState, { kind: "linked" }>;
  compact: boolean;
}) {
  const configuration = state.configuration;
  const displayName =
    configuration?.name || state.credential.name?.trim() || "Display vinculado";
  const location = configuration
    ? configuration.configuration.locationCityName &&
      configuration.configuration.locationState
      ? `${configuration.configuration.locationCityName}/${configuration.configuration.locationState}`
      : "Não informada"
    : "-";
  const store = configuration?.configuration.store;
  const storeLabel = store ? `${store.name} (#${store.id})` : "Não vinculada";
  const configurationStatus =
    state.configurationSync === "synced"
      ? "CONFIGURAÇÃO SINCRONIZADA"
      : state.configurationSync === "cached"
        ? "USANDO CONFIGURAÇÃO LOCAL"
        : state.configurationSync === "checking" && configuration
          ? "ATUALIZANDO EM SEGUNDO PLANO"
          : "AGUARDANDO CONFIGURAÇÃO";

  return (
    <View style={styles.centeredContent}>
      <View style={[styles.linkedCard, compact && styles.linkedCardCompact]}>
        <View style={styles.diagnosticHeader}>
          <View style={styles.diagnosticIdentity}>
            <View style={styles.successIconSmall}>
              <Text style={styles.successIconSmallText}>✓</Text>
            </View>
            <View style={styles.diagnosticHeadingCopy}>
              <Text style={styles.linkedEyebrow}>DISPOSITIVO VINCULADO</Text>
              <Text
                style={[styles.linkedName, compact && styles.linkedNameCompact]}
                numberOfLines={1}
              >
                {displayName}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.configurationBadge,
              state.configurationSync === "cached" &&
                styles.configurationBadgeCached,
            ]}
          >
            <Text style={styles.configurationBadgeText}>
              {configurationStatus}
            </Text>
          </View>
        </View>

        {configuration ? (
          <View style={styles.diagnosticBody}>
            <View style={styles.diagnosticTopGrid}>
              <View style={styles.diagnosticSection}>
                <Text style={styles.diagnosticSectionTitle}>GERAL</Text>
                <View style={styles.diagnosticValuesRow}>
                  <DiagnosticValue label="Loja" value={storeLabel} />
                  <DiagnosticValue label="Cidade / UF" value={location} />
                  <DiagnosticValue
                    label="Tema"
                    value={THEME_LABELS[configuration.configuration.theme]}
                  />
                </View>
              </View>

              <View style={styles.diagnosticSection}>
                <Text style={styles.diagnosticSectionTitle}>TEMPOS</Text>
                <View style={styles.diagnosticValuesRow}>
                  <DiagnosticValue
                    label="Tela de listagem"
                    value={`${configuration.configuration.listTransitionSeconds}s`}
                  />
                  <DiagnosticValue
                    label="Imagem promocional"
                    value={`${configuration.configuration.promoTransitionSeconds}s`}
                  />
                </View>
              </View>
            </View>

            <View style={styles.diagnosticSection}>
              <Text style={styles.diagnosticSectionTitle}>OPÇÕES</Text>
              <View style={styles.switchDiagnosticsRow}>
                <BooleanDiagnostic
                  label="Layout vertical"
                  value={configuration.configuration.verticalLayout}
                />
                <BooleanDiagnostic
                  label="Exibir logo"
                  value={configuration.configuration.showLogo}
                />
                <BooleanDiagnostic
                  label="Apenas promocional"
                  value={configuration.configuration.promotionalOnly}
                />
                <BooleanDiagnostic
                  label="Exibir notícias"
                  value={configuration.configuration.showNews}
                />
              </View>
            </View>

            <View style={styles.footerDiagnostic}>
              <Text style={styles.diagnosticSectionTitle}>TEXTO DE RODAPÉ</Text>
              <Text style={styles.footerDiagnosticText} numberOfLines={2}>
                {configuration.configuration.footerText || "Não informado"}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.configurationLoadingCard}>
            <ActivityIndicator size="large" color={colors.brand.secondary} />
            <View style={styles.configurationLoadingCopy}>
              <Text style={styles.configurationLoadingTitle}>
                Buscando configuração do Display
              </Text>
              <Text style={styles.configurationLoadingText}>
                O vínculo está preservado. Uma nova tentativa será feita
                automaticamente quando a API estiver disponível.
              </Text>
            </View>
          </View>
        )}

        <View style={styles.linkedStatusRow}>
          <View
            style={[
              styles.connectionDot,
              state.connection === "online"
                ? styles.connectionDotOnline
                : state.connection === "offline"
                  ? styles.connectionDotOffline
                  : styles.connectionDotChecking,
            ]}
          />
          <Text style={styles.linkedStatusText}>
            {state.connection === "online"
              ? "Vínculo confirmado e heartbeat ativo"
              : state.connection === "offline"
                ? "Vínculo preservado · tentando reconectar"
                : "Validando credencial do Display..."}
            {configuration
              ? ` · última sincronização ${new Date(
                  configuration.synchronizedAt,
                ).toLocaleString("pt-BR")}`
              : ""}
          </Text>
        </View>
      </View>
    </View>
  );
}

function DiagnosticValue({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.diagnosticValue}>
      <Text style={styles.diagnosticLabel}>{label}</Text>
      <Text style={styles.diagnosticValueText} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function BooleanDiagnostic({
  label,
  value,
}: {
  label: string;
  value: boolean;
}) {
  return (
    <View style={styles.booleanDiagnostic}>
      <View
        style={[
          styles.booleanIndicator,
          value ? styles.booleanIndicatorOn : styles.booleanIndicatorOff,
        ]}
      />
      <Text style={styles.booleanLabel}>{label}</Text>
      <Text
        style={[
          styles.booleanValue,
          value ? styles.booleanValueOn : styles.booleanValueOff,
        ]}
      >
        {value ? "SIM" : "NÃO"}
      </Text>
    </View>
  );
}

function AttentionScreen({
  state,
  compact,
}: {
  state: Extract<DisplayConnectionState, { kind: "attention" }>;
  compact: boolean;
}) {
  return (
    <View style={styles.centeredContent}>
      <View style={[styles.messageCard, compact && styles.messageCardCompact]}>
        <Text style={styles.attentionIcon}>!</Text>
        <Text
          style={[styles.messageTitle, compact && styles.messageTitleCompact]}
        >
          Vinculação precisa ser reiniciada
        </Text>
        <Text
          style={[styles.messageText, compact && styles.messageTextCompact]}
        >
          {state.message}
        </Text>
      </View>
    </View>
  );
}

export default function App() {
  const { width, height } = useWindowDimensions();
  const compact = width < 1300 || height < 720;
  const state = useDisplayConnection();

  return (
    <>
      {state.kind === "linked" && state.configuration ? (
        <View style={styles.playerScreen}>
          <StatusBar hidden />
          <DisplayPlayer
            displayId={state.credential.displayId}
            credential={state.credential}
            configuration={state.configuration.configuration}
            connection={state.connection}
          />
        </View>
      ) : (
        <View style={[styles.screen, compact && styles.screenCompact]}>
          <StatusBar hidden />
          <View pointerEvents="none" style={styles.brandRail} />
          <View pointerEvents="none" style={styles.orangeAccent} />
          <View pointerEvents="none" style={styles.greenGlow} />

          <BrandHeader status={state} />

          {state.kind === "starting" || state.kind === "connecting" ? (
            <ConnectingScreen state={state} compact={compact} />
          ) : state.kind === "pairing" ? (
            <PairingScreen state={state} compact={compact} />
          ) : state.kind === "linked" ? (
            <LinkedScreen state={state} compact={compact} />
          ) : (
            <AttentionScreen state={state} compact={compact} />
          )}

          <View style={styles.footer}>
            <Text style={styles.footerText}>PDT DISPLAY</Text>
            <Text style={styles.footerMeta}>Android TV / Google TV</Text>
          </View>
        </View>
      )}
      {/* Montagem única: evita duplicar timer/listener e preservar o download
          quando a tela muda entre vinculação, configuração e player. */}
      <DisplayUpdateCoordinator
        credential={state.kind === "linked" ? state.credential : null}
      />
    </>
  );
}

const styles = StyleSheet.create({
  playerScreen: {
    flex: 1,
    backgroundColor: colors.background.shell,
  },
  screen: {
    flex: 1,
    minWidth: 640,
    minHeight: 360,
    overflow: "hidden",
    backgroundColor: colors.background.shell,
    paddingHorizontal: 80,
    paddingVertical: 48,
  },
  screenCompact: {
    paddingHorizontal: 48,
    paddingVertical: 28,
  },
  brandRail: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 18,
    backgroundColor: colors.brand.primary,
  },
  orangeAccent: {
    position: "absolute",
    width: 520,
    height: 520,
    borderRadius: 260,
    right: -250,
    top: -310,
    backgroundColor: colors.brand.secondary,
    opacity: 0.2,
  },
  greenGlow: {
    position: "absolute",
    width: 680,
    height: 680,
    borderRadius: 340,
    left: -420,
    bottom: -440,
    backgroundColor: colors.brand.primary,
    opacity: 0.28,
  },
  topbar: {
    zIndex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  brandLogo: {
    width: 68,
    height: 68,
    borderRadius: 16,
  },
  wordmark: {
    gap: 2,
  },
  wordmarkText: {
    color: colors.text.primary,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: 2.4,
  },
  wordmarkProduct: {
    color: colors.text.muted,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 3.6,
  },
  connectionBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  connectionDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
  },
  connectionDotOnline: {
    backgroundColor: colors.status.success,
  },
  connectionDotOffline: {
    backgroundColor: colors.status.warning,
  },
  connectionDotChecking: {
    backgroundColor: colors.brand.secondary,
  },
  connectionText: {
    color: colors.text.secondary,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  centeredContent: {
    zIndex: 1,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  messageCard: {
    width: "70%",
    maxWidth: 1050,
    minHeight: 430,
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 28,
    backgroundColor: "rgba(51, 51, 47, 0.94)",
    padding: 58,
  },
  messageCardCompact: {
    minHeight: 300,
    padding: 36,
  },
  messageTitle: {
    color: colors.text.primary,
    fontSize: 44,
    fontWeight: "800",
    textAlign: "center",
  },
  messageTitleCompact: {
    fontSize: 32,
  },
  messageText: {
    maxWidth: 780,
    color: colors.text.secondary,
    fontSize: 24,
    lineHeight: 35,
    textAlign: "center",
  },
  messageTextCompact: {
    fontSize: 19,
    lineHeight: 28,
  },
  automaticRetryText: {
    color: colors.text.muted,
    fontSize: 16,
  },
  pairingContent: {
    zIndex: 1,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 72,
  },
  pairingContentCompact: {
    gap: 40,
  },
  pairingCopy: {
    flex: 0.9,
  },
  eyebrow: {
    marginBottom: 18,
    color: "#F3A36F",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 2.4,
  },
  pairingTitle: {
    maxWidth: 760,
    color: colors.text.primary,
    fontSize: 56,
    fontWeight: "800",
    lineHeight: 66,
    letterSpacing: -1,
  },
  pairingTitleCompact: {
    fontSize: 40,
    lineHeight: 48,
  },
  pairingInstructions: {
    maxWidth: 760,
    marginTop: 26,
    color: colors.text.secondary,
    fontSize: 24,
    lineHeight: 36,
  },
  pairingInstructionsCompact: {
    marginTop: 18,
    fontSize: 18,
    lineHeight: 27,
  },
  waitingRow: {
    marginTop: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  waitingText: {
    flex: 1,
    color: colors.text.muted,
    fontSize: 17,
    lineHeight: 24,
  },
  codeCard: {
    flex: 1.1,
    minHeight: 470,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(243, 163, 111, 0.55)",
    borderRadius: 30,
    backgroundColor: "rgba(51, 51, 47, 0.96)",
    padding: 48,
  },
  codeCardCompact: {
    minHeight: 330,
    padding: 30,
  },
  codeLabel: {
    color: colors.text.muted,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 2.4,
  },
  pairingCode: {
    marginTop: 32,
    color: colors.text.primary,
    fontSize: 112,
    fontWeight: "900",
    letterSpacing: 8,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  pairingCodeCompact: {
    marginTop: 22,
    fontSize: 72,
    letterSpacing: 5,
  },
  codeDivider: {
    width: "72%",
    height: 1,
    marginVertical: 30,
    backgroundColor: colors.border.subtle,
  },
  codeExpiration: {
    color: colors.text.secondary,
    fontSize: 17,
  },
  linkedCard: {
    width: "94%",
    maxWidth: 1500,
    minHeight: 610,
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "rgba(34, 197, 94, 0.35)",
    borderRadius: 30,
    backgroundColor: "rgba(51, 51, 47, 0.95)",
    padding: 38,
  },
  linkedCardCompact: {
    minHeight: 430,
    padding: 24,
  },
  diagnosticHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 24,
  },
  diagnosticIdentity: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  diagnosticHeadingCopy: {
    flex: 1,
  },
  successIconSmall: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 29,
    backgroundColor: "rgba(34, 197, 94, 0.14)",
    borderWidth: 2,
    borderColor: "rgba(34, 197, 94, 0.45)",
  },
  successIconSmallText: {
    color: "#BBF7D0",
    fontSize: 32,
    fontWeight: "800",
    lineHeight: 39,
  },
  linkedEyebrow: {
    color: "#86EFAC",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 2.2,
  },
  linkedName: {
    marginTop: 5,
    color: colors.text.primary,
    fontSize: 38,
    fontWeight: "800",
  },
  linkedNameCompact: {
    fontSize: 29,
  },
  configurationBadge: {
    borderWidth: 1,
    borderColor: "rgba(34, 197, 94, 0.35)",
    borderRadius: 999,
    backgroundColor: "rgba(34, 197, 94, 0.10)",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  configurationBadgeCached: {
    borderColor: "rgba(245, 158, 11, 0.42)",
    backgroundColor: "rgba(245, 158, 11, 0.10)",
  },
  configurationBadgeText: {
    color: colors.text.secondary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  diagnosticBody: {
    gap: 14,
    marginVertical: 18,
  },
  diagnosticTopGrid: {
    flexDirection: "row",
    gap: 14,
  },
  diagnosticSection: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: 18,
    backgroundColor: "rgba(31, 31, 28, 0.62)",
    padding: 17,
  },
  diagnosticSectionTitle: {
    color: colors.text.muted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.7,
  },
  diagnosticValuesRow: {
    flexDirection: "row",
    gap: 18,
    marginTop: 12,
  },
  diagnosticValue: {
    flex: 1,
  },
  diagnosticLabel: {
    color: colors.text.muted,
    fontSize: 13,
  },
  diagnosticValueText: {
    marginTop: 5,
    color: colors.text.primary,
    fontSize: 22,
    fontWeight: "700",
  },
  switchDiagnosticsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  booleanDiagnostic: {
    flex: 1,
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    paddingHorizontal: 12,
  },
  booleanIndicator: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  booleanIndicatorOn: {
    backgroundColor: colors.status.success,
  },
  booleanIndicatorOff: {
    backgroundColor: colors.text.muted,
  },
  booleanLabel: {
    flex: 1,
    color: colors.text.secondary,
    fontSize: 13,
  },
  booleanValue: {
    fontSize: 12,
    fontWeight: "900",
  },
  booleanValueOn: {
    color: "#86EFAC",
  },
  booleanValueOff: {
    color: colors.text.muted,
  },
  footerDiagnostic: {
    borderLeftWidth: 4,
    borderLeftColor: colors.brand.secondary,
    borderRadius: 12,
    backgroundColor: "rgba(31, 31, 28, 0.62)",
    paddingHorizontal: 17,
    paddingVertical: 13,
  },
  footerDiagnosticText: {
    marginTop: 6,
    color: colors.text.secondary,
    fontSize: 17,
    lineHeight: 23,
  },
  configurationLoadingCard: {
    flex: 1,
    minHeight: 300,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
    marginVertical: 20,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: 20,
    backgroundColor: "rgba(31, 31, 28, 0.55)",
    padding: 40,
  },
  configurationLoadingCopy: {
    maxWidth: 760,
  },
  configurationLoadingTitle: {
    color: colors.text.primary,
    fontSize: 28,
    fontWeight: "800",
  },
  configurationLoadingText: {
    marginTop: 8,
    color: colors.text.secondary,
    fontSize: 18,
    lineHeight: 27,
  },
  linkedStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  linkedStatusText: {
    flex: 1,
    color: colors.text.muted,
    fontSize: 16,
  },
  attentionIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(245, 158, 11, 0.14)",
    color: "#FCD34D",
    fontSize: 48,
    fontWeight: "800",
    lineHeight: 70,
    textAlign: "center",
  },
  footer: {
    zIndex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  footerText: {
    color: colors.text.secondary,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 1.6,
  },
  footerMeta: {
    color: colors.text.muted,
    fontSize: 13,
  },
});
