import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/src/components/ui";
import type { SyncJobPhase, SyncJobStatus } from "@/src/database/types";
import { retryPersistedSync } from "@/src/features/sync/background/sync-scheduler";
import { usePersistedSyncJob } from "@/src/features/sync/hooks/use-persisted-sync-job";
import { spacing, typography } from "@/src/theme/tokens";
import { type AppTheme, useThemedStyles } from "@/src/theme/theme-provider";

const STATUS_LABELS: Readonly<Record<SyncJobStatus, string>> = {
  pending: "Pendente",
  running: "Em andamento",
  waiting_network: "Aguardando internet",
  waiting_auth: "Aguardando autenticação",
  retry: "Nova tentativa agendada",
  cancelling: "Cancelando",
  success: "Concluída",
  failed: "Falha",
  cancelled: "Cancelada",
};

const PHASE_LABELS: Readonly<Record<SyncJobPhase, string>> = {
  queued: "Na fila",
  users: "Usuários",
  push_outbox: "Etapa antiga ignorada",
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

export function SyncJobStatusCard({ userId }: { userId: number | null }) {
  const styles = useThemedStyles(createStyles);
  const { job, errorMessage, refresh } = usePersistedSyncJob(userId);
  const [retrying, setRetrying] = useState(false);

  if (!job && errorMessage) {
    return (
      <Text style={styles.error}>
        Estado da sincronização indisponível: {errorMessage}
      </Text>
    );
  }

  if (!job) {
    return (
      <Text style={styles.empty}>Nenhum job de sincronização registrado.</Text>
    );
  }

  const total = Math.max(job.total_operations, 1);
  const completed = Math.min(job.completed_operations, total);
  const progress = Math.round((completed / total) * 100);
  const canRetry = job.status === "failed" || job.status === "cancelled";

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.status}>{STATUS_LABELS[job.status]}</Text>
        <Text style={styles.progress}>{progress}%</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progress}%` }]} />
      </View>
      <Text style={styles.phase}>{PHASE_LABELS[job.phase]}</Text>
      <Text style={styles.meta}>
        {completed} de {total} operações · atualizado em{" "}
        {new Date(job.updated_at).toLocaleString("pt-BR")}
      </Text>
      {job.last_error_message ? (
        <Text style={styles.error}>{job.last_error_message}</Text>
      ) : null}
      {job.status === "waiting_auth" ? (
        <Text style={styles.help}>
          O dispositivo requer intervenção administrativa; os dados foram
          preservados.
        </Text>
      ) : null}
      {job.status === "waiting_network" ? (
        <Text style={styles.help}>
          O sistema retomará o job quando a conexão voltar.
        </Text>
      ) : null}
      {canRetry ? (
        <Button
          label="Tentar novamente"
          loading={retrying}
          size="sm"
          variant="secondary"
          onPress={() => {
            setRetrying(true);
            void retryPersistedSync(job.job_id, job.user_id)
              .then(() => refresh())
              .finally(() => setRetrying(false));
          }}
        />
      ) : null}
    </View>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      gap: spacing.sm,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      borderRadius: 12,
      backgroundColor: theme.colors.background.surfaceMuted,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    status: {
      color: theme.colors.text.primary,
      fontSize: typography.size.sm,
      fontWeight: typography.weight.semibold,
    },
    progress: {
      color: theme.colors.brand.primary,
      fontSize: typography.size.sm,
      fontWeight: typography.weight.bold,
    },
    track: {
      height: 6,
      overflow: "hidden",
      borderRadius: 999,
      backgroundColor: theme.colors.border.default,
    },
    fill: {
      height: "100%",
      borderRadius: 999,
      backgroundColor: theme.colors.brand.primary,
    },
    phase: {
      color: theme.colors.text.primary,
      fontSize: typography.size.sm,
    },
    meta: {
      color: theme.colors.text.muted,
      fontSize: typography.size.xs,
    },
    error: {
      color: theme.colors.status.error,
      fontSize: typography.size.sm,
    },
    help: {
      color: theme.colors.text.secondary,
      fontSize: typography.size.sm,
    },
    empty: {
      color: theme.colors.text.muted,
      fontSize: typography.size.sm,
    },
  });
