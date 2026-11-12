import { Button, Card } from "@/src/components/ui";
import { acknowledgeSyncJobResult } from "@/src/database/repositories";
import type { SyncJobPhase, SyncJobStatus } from "@/src/database/types";
import { formatPtBrCount } from "@/src/features/shared/text/pt-br";
import { cancelPersistedSync } from "@/src/features/sync/background/sync-scheduler";
import { shouldAutoDismissSyncModal } from "@/src/features/sync/components/sync-modal-policy";
import {
  parseSyncOperationProgress,
  selectCurrentSyncOperation,
} from "@/src/features/sync/engine/sync-operation-progress";
import { usePersistedSyncJob } from "@/src/features/sync/hooks/use-persisted-sync-job";
import {
  type AppTheme,
  useAppTheme,
  useThemedStyles,
} from "@/src/theme/theme-provider";
import { spacing, typography } from "@/src/theme/tokens";
import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, StyleSheet, Text, View } from "react-native";

const STATUS_LABELS: Record<SyncJobStatus, string> = {
  pending: "Sincronização pendente",
  running: "Sincronizando dados",
  waiting_network: "Aguardando internet",
  waiting_auth: "Dispositivo requer intervenção",
  retry: "Aguardando nova tentativa",
  cancelling: "Cancelando sincronização...",
  success: "Sincronização concluída",
  failed: "Falha na sincronização",
  cancelled: "Sincronização cancelada",
};

const PHASE_LABELS: Record<SyncJobPhase, string> = {
  queued: "Na fila",
  users: "Usuários e permissões",
  push_outbox: "Continuando sincronização",
  bootstrap: "Conta, lojas e permissões",
  products: "Produtos",
  exchange_reasons: "Motivos de troca",
  consumption_reasons: "Tipos de consumo",
  breakage_reasons: "Motivos de quebra",
  loss_reasons: "Motivos de perda",
  production_recipes: "Receitas de produção",
  balance_headers: "Balanços",
  finalize: "Finalizando",
  complete: "Concluída",
};

const TERMINAL_STATUSES = new Set<SyncJobStatus>([
  "success",
  "failed",
  "cancelled",
]);

const AUTO_DISMISS_DELAY_MS = 700;

const PHASE_OPERATIONS: Partial<Record<SyncJobPhase, string>> = {
  users: "users",
  bootstrap: "users",
  products: "products",
  exchange_reasons: "exchange_reasons",
  consumption_reasons: "consumption_reasons",
  breakage_reasons: "breakage_reasons",
  loss_reasons: "loss_reasons",
  production_recipes: "production_recipes",
  balance_headers: "balance_headers",
};

export function BlockingSyncModal() {
  const styles = useThemedStyles(createStyles);
  const theme = useAppTheme();
  const { job, errorMessage, refresh } = usePersistedSyncJob(null, true);
  const [confirmingCancellation, setConfirmingCancellation] = useState(false);
  const [requestingCancellation, setRequestingCancellation] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const visibleJobId = job?.job_id ?? null;
  const visibleJobStatus = job?.status ?? null;

  useEffect(() => {
    setConfirmingCancellation(false);
    setRequestingCancellation(false);
    setActionError(null);
  }, [visibleJobId]);

  useEffect(() => {
    if (
      !visibleJobId ||
      !visibleJobStatus ||
      !shouldAutoDismissSyncModal(visibleJobStatus)
    ) {
      return;
    }

    const timeout = setTimeout(() => {
      void (async () => {
        try {
          await acknowledgeSyncJobResult(
            visibleJobId,
            new Date().toISOString(),
          );
          await refresh();
        } catch (error) {
          setActionError(
            error instanceof Error
              ? error.message
              : "Não foi possível fechar o acompanhamento da sincronização.",
          );
        }
      })();
    }, AUTO_DISMISS_DELAY_MS);

    return () => clearTimeout(timeout);
  }, [refresh, visibleJobId, visibleJobStatus]);

  if (!job) return null;

  const jobId = job.job_id;
  const terminal = TERMINAL_STATUSES.has(job.status);
  const cancelling = job.status === "cancelling" || requestingCancellation;
  const operationProgress = parseSyncOperationProgress(
    job.operation_progress_json,
    job.job_type,
  );
  const currentOperation = selectCurrentSyncOperation(
    operationProgress,
    PHASE_OPERATIONS[job.phase],
  );
  const numberFormatter = new Intl.NumberFormat("pt-BR");
  const operationPercentage =
    currentOperation?.total != null && currentOperation.total > 0
      ? Math.min(
          100,
          Math.round(
            (currentOperation.processed / currentOperation.total) * 100,
          ),
        )
      : null;
  const operationCountLabel = currentOperation
    ? currentOperation.total == null
      ? currentOperation.processed > 0
        ? formatPtBrCount(
            currentOperation.processed,
            "item sincronizado",
            "itens sincronizados",
          )
        : currentOperation.status === "pending"
          ? "Aguardando"
          : "Processando..."
      : `${numberFormatter.format(currentOperation.processed)} de ${numberFormatter.format(currentOperation.total)}`
    : null;

  async function handleCancel(): Promise<void> {
    if (requestingCancellation) return;
    setConfirmingCancellation(false);
    setRequestingCancellation(true);
    setActionError(null);
    try {
      await cancelPersistedSync(jobId);
      await refresh();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Não foi possível solicitar o cancelamento.",
      );
      setRequestingCancellation(false);
    }
  }

  async function handleClose(): Promise<void> {
    if (!terminal) return;
    await acknowledgeSyncJobResult(jobId, new Date().toISOString());
    await refresh();
  }

  return (
    <Modal
      animationType="fade"
      onRequestClose={() => undefined}
      statusBarTranslucent
      transparent
      visible
    >
      <View style={styles.overlay}>
        <Card style={styles.card}>
          {confirmingCancellation ? (
            <>
              <Text style={styles.title}>Cancelar sincronização?</Text>
              <Text style={styles.description}>
                Os dados já sincronizados serão mantidos. Os itens restantes
                poderão ser sincronizados novamente depois.
              </Text>
              <Button
                block
                label="Continuar sincronizando"
                variant="secondary"
                onPress={() => setConfirmingCancellation(false)}
              />
              <Button
                block
                label="Cancelar sincronização"
                variant="warning"
                onPress={() => void handleCancel()}
              />
            </>
          ) : (
            <>
              <View style={styles.header}>
                {!terminal ? <ActivityIndicator size="small" /> : null}
                <Text accessibilityLiveRegion="polite" style={styles.title}>
                  {cancelling
                    ? "Cancelando sincronização..."
                    : STATUS_LABELS[job.status]}
                </Text>
              </View>

              {currentOperation ? (
                <View style={styles.operationRow}>
                  <View style={styles.operationIcon}>
                    {currentOperation.status === "running" ? (
                      <ActivityIndicator size="small" />
                    ) : (
                      <MaterialIcons
                        color={
                          currentOperation.status === "success"
                            ? theme.colors.badge.success.text
                            : currentOperation.status === "failed"
                              ? theme.colors.badge.error.text
                              : currentOperation.status === "cancelled"
                                ? theme.colors.badge.warning.text
                                : theme.colors.text.muted
                        }
                        name={
                          currentOperation.status === "success"
                            ? "check-circle"
                            : currentOperation.status === "failed"
                              ? "error"
                              : currentOperation.status === "cancelled"
                                ? "cancel"
                                : "radio-button-unchecked"
                        }
                        size={22}
                      />
                    )}
                  </View>
                  <View style={styles.operationText}>
                    <Text style={styles.operationLabel}>
                      {currentOperation.label}
                    </Text>
                    {operationPercentage != null ? (
                      <View style={styles.track}>
                        <View
                          style={[
                            styles.fill,
                            { width: `${operationPercentage}%` },
                          ]}
                        />
                      </View>
                    ) : null}
                    {operationCountLabel ? (
                      <Text style={styles.operationCount}>
                        {operationCountLabel}
                      </Text>
                    ) : null}
                    {currentOperation.message ? (
                      <Text style={styles.operationMessage}>
                        {currentOperation.message}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ) : (
                <Text style={styles.phase}>{PHASE_LABELS[job.phase]}</Text>
              )}

              {job.status === "waiting_network" ? (
                <Text style={styles.description}>
                  A sincronização será retomada quando a conexão estiver
                  disponível.
                </Text>
              ) : null}
              {job.status === "retry" ? (
                <Text style={styles.description}>
                  Uma falha temporária ocorreu. A próxima tentativa permanece
                  agendada.
                </Text>
              ) : null}
              {job.status === "waiting_auth" ? (
                <Text style={styles.error}>
                  {job.last_error_message ??
                    "O dispositivo precisa de liberação administrativa."}
                </Text>
              ) : job.last_error_message && job.status === "failed" ? (
                <Text style={styles.error}>{job.last_error_message}</Text>
              ) : null}
              {actionError || errorMessage ? (
                <Text style={styles.error}>{actionError ?? errorMessage}</Text>
              ) : null}

              {job.status === "failed" || (terminal && actionError) ? (
                <Button
                  block
                  label="Fechar"
                  onPress={() => void handleClose()}
                />
              ) : !terminal ? (
                <Button
                  block
                  disabled={cancelling}
                  label={
                    cancelling
                      ? "Cancelando sincronização..."
                      : "Cancelar sincronização"
                  }
                  loading={cancelling}
                  variant="warning"
                  onPress={() => setConfirmingCancellation(true)}
                />
              ) : null}
            </>
          )}
        </Card>
      </View>
    </Modal>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "center",
      paddingHorizontal: spacing.lg,
      backgroundColor: theme.colors.overlay.strong,
    },
    card: {
      width: "100%",
      maxWidth: 440,
      alignSelf: "center",
      gap: spacing.md,
      maxHeight: "90%",
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },
    title: {
      ...typography.textStyles.title,
      flexShrink: 1,
      color: theme.colors.text.primary,
    },
    phase: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
    },
    description: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
    },
    track: {
      height: 8,
      overflow: "hidden",
      borderRadius: 999,
      backgroundColor: theme.colors.border.default,
    },
    fill: {
      height: "100%",
      borderRadius: 999,
      backgroundColor: theme.colors.brand.primary,
    },
    error: {
      ...typography.textStyles.caption,
      color: theme.colors.badge.error.text,
    },
    operationRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
      borderWidth: 1,
      borderColor: theme.colors.border.subtle,
      borderRadius: 10,
      backgroundColor: theme.colors.background.surfaceMuted,
    },
    operationIcon: {
      width: 24,
      alignItems: "center",
    },
    operationText: {
      flex: 1,
      gap: 2,
    },
    operationLabel: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
    },
    operationCount: {
      ...typography.textStyles.caption,
      color: theme.colors.text.secondary,
    },
    operationMessage: {
      ...typography.textStyles.caption,
      color: theme.colors.badge.error.text,
    },
  });
