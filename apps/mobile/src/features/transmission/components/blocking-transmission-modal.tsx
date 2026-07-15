import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Button, Card } from '@/src/components/ui';
import type { TransmissionJobStatus } from '@/src/database/types';
import {
  cancelPersistedTransmission,
  dismissTransmissionResult,
} from '@/src/features/transmission/background/transmission-scheduler';
import {
  shouldAutoDismissTransmissionModal,
  shouldShowTransmissionModal,
} from '@/src/features/transmission/components/transmission-modal-policy';
import { usePersistedTransmissionJob } from '@/src/features/transmission/hooks/use-persisted-transmission-job';
import { formatPtBrCount } from '@/src/features/shared/text/pt-br';
import { spacing, typography } from '@/src/theme/tokens';
import { type AppTheme, useThemedStyles } from '@/src/theme/theme-provider';

const ACTIVE_STATUSES = new Set<TransmissionJobStatus>([
  'pending',
  'running',
  'waiting_network',
  'retry',
  'cancelling',
]);

const AUTO_DISMISS_DELAY_MS = 700;

const STATUS_LABELS: Record<TransmissionJobStatus, string> = {
  pending: 'Transmissão pendente',
  running: 'Transmitindo lançamentos',
  waiting_network: 'Aguardando conexão',
  retry: 'Tentando novamente',
  cancelling: 'Cancelando transmissão...',
  success: 'Transmissão concluída',
  partial_success: 'Transmissão concluída parcialmente',
  failed: 'Falha na transmissão',
  cancelled: 'Transmissão cancelada',
};

export function BlockingTransmissionModal() {
  const styles = useThemedStyles(createStyles);
  const { job, blockedBySync, errorMessage, refresh } = usePersistedTransmissionJob();
  const [confirmingCancellation, setConfirmingCancellation] = useState(false);
  const [requestingCancellation, setRequestingCancellation] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setConfirmingCancellation(false);
    setRequestingCancellation(false);
    setActionError(null);
  }, [job?.job_id]);

  const visibleJobId = job?.job_id ?? null;
  const visibleJobStatus = job?.status ?? null;

  useEffect(() => {
    if (
      !visibleJobId
      || !visibleJobStatus
      || !shouldAutoDismissTransmissionModal(visibleJobStatus)
    ) {
      return undefined;
    }

    const timeout = setTimeout(() => {
      void (async () => {
        try {
          await dismissTransmissionResult(visibleJobId);
          await refresh();
        } catch (error) {
          setActionError(
            error instanceof Error
              ? error.message
              : 'Não foi possível finalizar o acompanhamento da transmissão.',
          );
        }
      })();
    }, AUTO_DISMISS_DELAY_MS);

    return () => clearTimeout(timeout);
  }, [refresh, visibleJobId, visibleJobStatus]);

  if (!job || blockedBySync || !shouldShowTransmissionModal(job)) return null;

  const active = ACTIVE_STATUSES.has(job.status);
  const jobId = job.job_id;
  const cancelling = job.status === 'cancelling' || requestingCancellation;
  const formatter = new Intl.NumberFormat('pt-BR');
  const transmitted = formatter.format(job.transmitted_items);
  const total = formatter.format(job.total_items);
  const pending = formatter.format(job.pending_items);
  const failed = formatter.format(job.failed_items);

  async function handleCancel(): Promise<void> {
    if (requestingCancellation) return;
    setConfirmingCancellation(false);
    setRequestingCancellation(true);
    setActionError(null);
    try {
      await cancelPersistedTransmission(jobId);
      await refresh();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Não foi possível solicitar o cancelamento.',
      );
      setRequestingCancellation(false);
    }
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
              <Text style={styles.title}>Cancelar transmissão?</Text>
              <Text style={styles.description}>
                Os itens já transmitidos serão mantidos. Somente os itens restantes
                continuarão pendentes para uma futura transmissão.
              </Text>
              <Button
                block
                label="Continuar transmitindo"
                variant="secondary"
                onPress={() => setConfirmingCancellation(false)}
              />
              <Button
                block
                label="Cancelar transmissão"
                variant="warning"
                onPress={() => void handleCancel()}
              />
            </>
          ) : (
            <>
              <View style={styles.header}>
                {active ? <ActivityIndicator size="small" /> : (
                  <MaterialIcons
                    color={job.status === 'failed' ? '#DC2626' : '#16A34A'}
                    name={job.status === 'failed' ? 'error' : 'check-circle'}
                    size={24}
                  />
                )}
                <Text accessibilityLiveRegion="polite" style={styles.title}>
                  {STATUS_LABELS[job.status]}
                </Text>
              </View>

              <Text style={styles.routine}>{job.routine_label}</Text>
              <Text style={styles.progressText}>
                {formatPtBrCount(job.transmitted_items, 'item', 'itens')} de {total} — {job.progress_percent}%
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${job.progress_percent}%` }]} />
              </View>

              <View style={styles.summary}>
                <Text style={styles.description}>Transmitidos: {transmitted}</Text>
                <Text style={styles.description}>Pendentes: {pending}</Text>
                {job.failed_items > 0 ? (
                  <Text style={styles.error}>Com erro: {failed}</Text>
                ) : null}
              </View>

              {job.status === 'waiting_network' ? (
                <Text style={styles.description}>
                  A transmissão será retomada quando a internet estiver disponível.
                </Text>
              ) : null}
              {job.status === 'retry' ? (
                <Text style={styles.description}>
                  Uma falha temporária ocorreu. A nova tentativa permanece agendada.
                </Text>
              ) : null}
              {job.status === 'cancelled' ? (
                <Text style={styles.description}>
                  {formatPtBrCount(
                    job.transmitted_items,
                    'item foi mantido como transmitido',
                    'itens foram mantidos como transmitidos',
                  )}{' '}
                  e {formatPtBrCount(
                    job.pending_items,
                    'item permanece pendente',
                    'itens permanecem pendentes',
                  )}.
                </Text>
              ) : null}
              {job.last_error && ['failed', 'partial_success'].includes(job.status) ? (
                <Text style={styles.error}>{job.last_error}</Text>
              ) : null}
              {actionError || errorMessage ? (
                <Text style={styles.error}>{actionError ?? errorMessage}</Text>
              ) : null}

              {active ? (
                <Button
                  block
                  disabled={cancelling}
                  label={cancelling ? 'Cancelando transmissão...' : 'Cancelar transmissão'}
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
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      backgroundColor: theme.colors.overlay.strong,
    },
    card: {
      width: '100%',
      maxWidth: 440,
      alignSelf: 'center',
      gap: spacing.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    title: {
      ...typography.textStyles.title,
      flexShrink: 1,
      color: theme.colors.text.primary,
    },
    routine: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
    },
    progressText: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.brand.primary,
    },
    track: {
      height: 10,
      overflow: 'hidden',
      borderRadius: 999,
      backgroundColor: theme.colors.border.default,
    },
    fill: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: theme.colors.brand.primary,
    },
    summary: {
      gap: 4,
    },
    description: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
    },
    error: {
      ...typography.textStyles.caption,
      color: theme.colors.badge.error.text,
    },
  });
