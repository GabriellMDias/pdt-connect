import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { colors } from "../theme";
import type {
  DisplayReleaseMetadata,
  InstalledDisplayVersion,
} from "./types";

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

function formatBytes(bytes: number): string {
  const mebibytes = bytes / (1024 * 1024);
  return mebibytes >= 1024
    ? `${(mebibytes / 1024).toFixed(1)} GB`
    : `${mebibytes.toFixed(1)} MB`;
}

function TvButton({
  label,
  variant = "primary",
  preferred = false,
  onPress,
}: {
  label: string;
  variant?: "primary" | "secondary" | "danger";
  preferred?: boolean;
  onPress: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      hasTVPreferredFocus={preferred}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={[
        styles.button,
        variant === "secondary" && styles.buttonSecondary,
        variant === "danger" && styles.buttonDanger,
        focused && styles.buttonFocused,
      ]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

export function DisplayUpdateModal(props: Props) {
  if (!props.installed || !props.release) return null;

  const title =
    props.phase === "READY"
      ? "Atualização pronta para instalar"
      : props.phase === "PERMISSION"
        ? "Permissão necessária"
        : props.phase === "ERROR"
          ? "Não foi possível atualizar"
          : "Nova versão disponível";
  const description =
    props.phase === "READY"
      ? "O arquivo foi validado. Abra o instalador e confirme a atualização do Android."
      : props.phase === "PERMISSION"
        ? "Habilite “Permitir desta fonte” para o PDT Display e volte para continuar."
        : props.phase === "ERROR"
          ? "O player continua funcionando. Verifique a conexão e tente novamente quando desejar."
          : "A atualização pode ser baixada em segundo plano sem interromper o conteúdo.";

  return (
    <Modal
      animationType="fade"
      transparent
      visible={props.visible}
      onRequestClose={props.onLater}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.eyebrow}>PDT DISPLAY</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>

          <View style={styles.versionRow}>
            <View style={styles.versionBlock}>
              <Text style={styles.label}>VERSÃO INSTALADA</Text>
              <Text style={styles.value}>
                {props.installed.versionName} · build {props.installed.versionCode}
              </Text>
            </View>
            <View style={styles.versionBlock}>
              <Text style={styles.label}>NOVA VERSÃO</Text>
              <Text style={styles.value}>
                {props.release.versionName} · build {props.release.versionCode}
              </Text>
            </View>
            <View style={styles.sizeBlock}>
              <Text style={styles.label}>TAMANHO</Text>
              <Text style={styles.value}>
                {formatBytes(props.release.fileSizeBytes)}
              </Text>
            </View>
          </View>

          <ScrollView style={styles.notes} contentContainerStyle={styles.notesContent}>
            <Text style={styles.label}>NOVIDADES</Text>
            <Text style={styles.notesText}>
              {props.release.changelog || "Sem observações para esta versão."}
            </Text>
          </ScrollView>

          {props.error ? <Text style={styles.error}>{props.error}</Text> : null}

          <View style={styles.actions}>
            {props.phase === "AVAILABLE" || props.phase === "ERROR" ? (
              <TvButton
                label={props.phase === "ERROR" ? "Tentar novamente" : "Atualizar"}
                preferred
                onPress={props.onDownload}
              />
            ) : null}
            {props.phase === "READY" ? (
              <TvButton label="Abrir instalador" preferred onPress={props.onInstall} />
            ) : null}
            {props.phase === "PERMISSION" ? (
              <>
                <TvButton
                  label="Permitir desta fonte"
                  preferred
                  onPress={props.onOpenPermission}
                />
                <TvButton
                  label="Já permiti · instalar"
                  variant="secondary"
                  onPress={props.onInstall}
                />
              </>
            ) : null}
            <TvButton label="Depois" variant="secondary" onPress={props.onLater} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function DisplayUpdateProgress({ progress }: { progress: number }) {
  const percent = Math.max(0, Math.min(100, Math.round(progress * 100)));
  return (
    <View pointerEvents="none" style={styles.progressBadge}>
      <Text style={styles.progressTitle}>ATUALIZAÇÃO</Text>
      <Text style={styles.progressValue}>{percent}%</Text>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${percent}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.70)",
    padding: 44,
  },
  card: {
    width: "72%",
    maxWidth: 1040,
    maxHeight: "86%",
    borderWidth: 2,
    borderColor: colors.border.default,
    borderRadius: 28,
    backgroundColor: "rgba(31,31,28,0.98)",
    padding: 42,
    gap: 18,
  },
  eyebrow: {
    color: "#F3A36F",
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: 2.5,
  },
  title: { color: colors.text.primary, fontSize: 40, fontWeight: "800" },
  description: { color: colors.text.secondary, fontSize: 22, lineHeight: 31 },
  versionRow: { flexDirection: "row", gap: 14 },
  versionBlock: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.07)",
    padding: 16,
    gap: 5,
  },
  sizeBlock: {
    minWidth: 160,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.07)",
    padding: 16,
    gap: 5,
  },
  label: { color: colors.text.muted, fontSize: 13, fontWeight: "800", letterSpacing: 1.2 },
  value: { color: colors.text.primary, fontSize: 20, fontWeight: "700" },
  notes: {
    maxHeight: 125,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: 14,
  },
  notesContent: { padding: 16, gap: 7 },
  notesText: { color: colors.text.secondary, fontSize: 18, lineHeight: 26 },
  error: { color: "#FCA5A5", fontSize: 18, lineHeight: 25 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 16, marginTop: 4 },
  button: {
    minWidth: 210,
    minHeight: 58,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "transparent",
    borderRadius: 14,
    backgroundColor: colors.brand.primary,
    paddingHorizontal: 28,
  },
  buttonSecondary: { backgroundColor: "rgba(255,255,255,0.10)" },
  buttonDanger: { backgroundColor: colors.brand.secondary },
  buttonFocused: { borderColor: colors.border.focus, transform: [{ scale: 1.04 }] },
  buttonText: { color: colors.text.primary, fontSize: 19, fontWeight: "800" },
  progressBadge: {
    position: "absolute",
    top: 34,
    right: 34,
    width: 240,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 16,
    backgroundColor: "rgba(22,22,20,0.92)",
    padding: 15,
    gap: 7,
    zIndex: 100,
  },
  progressTitle: { color: colors.text.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1.5 },
  progressValue: { color: colors.text.primary, fontSize: 21, fontWeight: "800" },
  progressTrack: { height: 7, borderRadius: 99, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.12)" },
  progressFill: { height: "100%", borderRadius: 99, backgroundColor: colors.brand.primaryHover },
});
