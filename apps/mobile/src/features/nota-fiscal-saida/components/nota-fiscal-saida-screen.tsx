import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { type Href, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Card } from '@/src/components/ui';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import { NotaFiscalSaidaPasswordModal } from '@/src/features/nota-fiscal-saida/components/nota-fiscal-saida-password-modal';
import {
  createLocalNotaFiscalSaidaConference,
  deleteLocalNotaFiscalSaidaConference,
  listLocalNotaFiscalSaidaConferences,
  prepareLocalNotaFiscalSaidaTransmission,
} from '@/src/features/nota-fiscal-saida/data/nota-fiscal-saida-db';
import type { LocalNotaFiscalSaidaConference } from '@/src/features/nota-fiscal-saida/types';
import { FeatureScreenLayout } from '@/src/features/shared/components/feature-screen-layout';
import { OperationalFab } from '@/src/features/shared/operational-entry/components/operational-fab';
import { TransmissionHeader } from '@/src/features/shared/operational-entry/components/transmission-header';
import { TransmissionStatusBadge } from '@/src/features/shared/operational-entry/components/transmission-status-badge';
import { SwipeDeleteCard } from '@/src/features/shared/operational-entry/components/swipe-delete-card';
import { getProductCatalogLastSyncedAt } from '@/src/features/shared/products/data/product-catalog-db';
import { enqueuePendingSyncOutbox } from '@/src/features/sync/services/sync-enqueue.service';
import { useTransmissionDataRefresh } from '@/src/features/transmission/services/transmission-data-events';
import { subscribeToTransmissionJobChanges } from '@/src/features/transmission/services/transmission-job-events';
import { spacing, typography } from '@/src/theme/tokens';
import { useAppTheme, useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';

function deriveErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Não foi possível concluir a operação.';
}

export function NotaFiscalSaidaScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const currentUser = useAuthStore((state) => state.currentUser);
  const currentStoreId = useAuthStore((state) => state.currentStoreId);
  const currentStore = useAuthStore((state) => state.currentStore);
  const [conferences, setConferences] = useState<LocalNotaFiscalSaidaConference[]>([]);
  const [catalogLastSyncedAt, setCatalogLastSyncedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [invoicePassword, setInvoicePassword] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deletingConferenceId, setDeletingConferenceId] = useState<string | null>(null);
  const [isPreparingTransmission, setIsPreparingTransmission] = useState(false);
  const [transmissionError, setTransmissionError] = useState<string | null>(null);

  const refreshConferences = useCallback(async () => {
    if (!currentUser || !currentStoreId) {
      setConferences([]);
      setCatalogLastSyncedAt(null);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const [nextConferences, lastSyncedAt] = await Promise.all([
        listLocalNotaFiscalSaidaConferences({
          userId: currentUser.id,
          storeId: currentStoreId,
        }),
        getProductCatalogLastSyncedAt(currentUser.id, currentStoreId),
      ]);
      setConferences(nextConferences);
      setCatalogLastSyncedAt(lastSyncedAt);
    } catch (error) {
      setLoadError(deriveErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [currentStoreId, currentUser]);

  useFocusEffect(
    useCallback(() => {
      void refreshConferences();
    }, [refreshConferences]),
  );
  useTransmissionDataRefresh('outgoing_invoice', refreshConferences);

  useEffect(
    () => subscribeToTransmissionJobChanges(() => void refreshConferences()),
    [refreshConferences],
  );

  const retransmittableConferences = conferences.filter(
    (conference) =>
      (conference.syncStatus === 'pending' && conference.pendingItemCount > 0) ||
      ['error_temporary', 'error_permanent'].includes(conference.syncStatus),
  );
  function handleOpenPasswordModal() {
    setInvoicePassword('');
    setCreateError(null);
    setPasswordModalVisible(true);
  }

  function handleClosePasswordModal() {
    if (isCreating) return;
    setPasswordModalVisible(false);
    setInvoicePassword('');
    setCreateError(null);
  }

  async function handleCreateConference() {
    if (isCreating || !invoicePassword) return;

    if (!currentUser || !currentStoreId) {
      setCreateError('Selecione a loja atual antes de iniciar a conferência.');
      return;
    }

    try {
      setIsCreating(true);
      setCreateError(null);
      const conference = await createLocalNotaFiscalSaidaConference({
        userId: currentUser.id,
        storeId: currentStoreId,
        invoicePassword,
      });

      setPasswordModalVisible(false);
      setInvoicePassword('');
      router.push({
        pathname: '/saida-coleta' as Href,
        params: { conferenceId: conference.id },
      } as Href);
    } catch (error) {
      setCreateError(deriveErrorMessage(error));
    } finally {
      setIsCreating(false);
    }
  }

  function handleOpenConference(conference: LocalNotaFiscalSaidaConference) {
    router.push({
      pathname: '/saida-items' as Href,
      params: { conferenceId: conference.id },
    } as Href);
  }

  async function handleTransmit() {
    if (!currentUser || !currentStoreId || isPreparingTransmission) return;

    try {
      setIsPreparingTransmission(true);
      setTransmissionError(null);
      const prepared = await prepareLocalNotaFiscalSaidaTransmission({
        userId: currentUser.id,
        storeId: currentStoreId,
      });
      await refreshConferences();

      if (prepared.eventCount === 0) {
        throw new Error('Não há Conferências de NF Saída com itens pendentes para transmitir.');
      }

      await enqueuePendingSyncOutbox({
        userId: currentUser.id,
        storeId: currentStoreId,
        eventTypePrefix: 'outgoing_invoice.',
        scope: 'outgoing_invoice.push',
        triggerSource: 'manual',
      });
      await refreshConferences();
    } catch (error) {
      setTransmissionError(deriveErrorMessage(error));
      await refreshConferences();
    } finally {
      setIsPreparingTransmission(false);
    }
  }

  function handleRemoveConference(conference: LocalNotaFiscalSaidaConference) {
    if (!currentUser || !currentStoreId || deletingConferenceId) return;

    Alert.alert(
      'Excluir NF Saída',
      `Deseja excluir a NF Saída ${conference.invoicePassword} e todos os seus ${conference.itemCount} item(ns) coletados?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                setDeletingConferenceId(conference.id);
                await deleteLocalNotaFiscalSaidaConference({
                  id: conference.id,
                  userId: currentUser.id,
                  storeId: currentStoreId,
                });
                setConferences((current) =>
                  current.filter((item) => item.id !== conference.id),
                );
                await refreshConferences();
              } catch (error) {
                Alert.alert('Erro', deriveErrorMessage(error));
              } finally {
                setDeletingConferenceId(null);
              }
            })();
          },
        },
      ],
    );
  }

  const listHeader = (
    <View>
      <TransmissionHeader
        currentStoreLabel={
          currentStore
            ? `Loja atual: ${currentStore.id} - ${currentStore.description}`
            : 'Loja atual: nenhuma loja sincronizada'
        }
        lastSyncedAt={catalogLastSyncedAt}
        transmitButtonDisabled={
          retransmittableConferences.length === 0 || isPreparingTransmission
        }
        transmitButtonLabel="TRANSMITIR"
        transmitButtonLoading={isPreparingTransmission}
        onTransmit={() => void handleTransmit()}
      />
      {transmissionError ? (
        <Text style={styles.transmissionError}>{transmissionError}</Text>
      ) : null}
    </View>
  );

  return (
    <>
      <FeatureScreenLayout
        contentContainerStyle={styles.body}
        onBackPress={() => router.back()}
        padded={false}
        title="Nota Fiscal"
      >
        <FlatList
          contentContainerStyle={styles.listContent}
          data={conferences}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            isLoading ? (
              <View style={styles.emptyState}>
                <ActivityIndicator color={theme.colors.brand.primaryStrong} size="large" />
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>
                  {loadError ? 'Não foi possível carregar as conferências' : 'Nenhuma nota coletada'}
                </Text>
                <Text style={styles.emptyText}>
                  {loadError ?? 'Use o botão + para iniciar uma Conferência de NF Saída.'}
                </Text>
              </View>
            )
          }
          ListHeaderComponent={listHeader}
          renderItem={({ item }) => (
            <View style={styles.listItemWrap}>
              <SwipeDeleteCard
                deleteHelper="Deslize para a direita para excluir esta NF e seus itens."
                deleteTitle="Excluir NF Saída"
                onDelete={() => {
                  handleRemoveConference(item);
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    handleOpenConference(item);
                  }}
                  style={({ pressed }) => pressed && styles.invoicePressed}
                >
                  <Card padded={false} style={styles.invoiceCard}>
                    <View style={styles.invoiceCardContent}>
                      <View style={styles.invoiceDataSection}>
                        <View style={styles.invoiceHeader}>
                          <View style={styles.invoiceCopy}>
                            <Text style={styles.invoiceEyebrow}>NF SAÍDA</Text>
                            <Text style={styles.invoiceTitle}>Senha da Nota Fiscal Saída</Text>
                          </View>
                          <Feather color={theme.colors.text.muted} name="chevron-right" size={18} />
                        </View>
                        <Text style={styles.invoicePassword}>{item.invoicePassword}</Text>
                        <Text style={styles.invoiceMetadata}>
                          Itens coletados:{' '}
                          <Text style={styles.invoiceMetadataValue}>{item.itemCount}</Text>
                        </Text>
                        {item.lastErrorMessage &&
                        ['error_temporary', 'error_permanent'].includes(item.syncStatus) ? (
                          <Text style={styles.invoiceError}>{item.lastErrorMessage}</Text>
                        ) : null}
                      </View>
                      <TransmissionStatusBadge
                        entry={{
                          syncStatus: item.syncStatus,
                          serverAckStatus: item.serverAckStatus,
                        }}
                      />
                    </View>
                  </Card>
                </Pressable>
              </SwipeDeleteCard>
            </View>
          )}
        />

        <OperationalFab onPress={handleOpenPasswordModal} />
      </FeatureScreenLayout>

      <NotaFiscalSaidaPasswordModal
        errorMessage={createError}
        password={invoicePassword}
        saving={isCreating}
        visible={passwordModalVisible}
        onChangePassword={(value) => {
          setInvoicePassword(value);
          setCreateError(null);
        }}
        onClose={handleClosePasswordModal}
        onConfirm={() => {
          void handleCreateConference();
        }}
      />

    </>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    body: {
      flex: 1,
    },
    listContent: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.lg,
      paddingBottom: 112,
    },
    emptyState: {
      minHeight: 260,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      gap: spacing.xs,
    },
    emptyTitle: {
      color: theme.colors.text.primary,
      fontSize: typography.size.lg,
      lineHeight: typography.lineHeight.lg,
      fontWeight: '700',
      textAlign: 'center',
    },
    emptyText: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
      maxWidth: 300,
      textAlign: 'center',
    },
    invoicePressed: {
      opacity: 0.94,
    },
    listItemWrap: {
      marginBottom: spacing.sm,
    },
    invoiceCard: {
      overflow: 'hidden',
    },
    invoiceCardContent: {
      minHeight: 150,
      flexDirection: 'row',
    },
    invoiceDataSection: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.md,
      gap: spacing.xs,
    },
    invoiceHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    invoiceCopy: {
      flex: 1,
      gap: spacing.xxs,
    },
    invoiceEyebrow: {
      ...typography.textStyles.caption,
      color: theme.colors.brand.primaryStrong,
      textTransform: 'uppercase',
    },
    invoiceTitle: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
    },
    invoicePassword: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
      fontSize: typography.size.lg,
      lineHeight: typography.lineHeight.lg,
    },
    invoiceMetadata: {
      ...typography.textStyles.caption,
      color: theme.colors.text.secondary,
    },
    invoiceMetadataValue: {
      color: theme.colors.text.primary,
      fontWeight: '700',
    },
    invoiceError: {
      ...typography.textStyles.caption,
      color: theme.colors.badge.error.text,
    },
    transmissionError: {
      ...typography.textStyles.caption,
      color: theme.colors.badge.error.text,
      marginBottom: spacing.md,
    },
  });
