import { useFocusEffect } from '@react-navigation/native';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import { NotaFiscalSaidaItemListItem } from '@/src/features/nota-fiscal-saida/components/nota-fiscal-saida-item-list-item';
import {
  deleteLocalNotaFiscalSaidaItem,
  getLocalNotaFiscalSaidaConference,
  listLocalNotaFiscalSaidaItems,
  prepareLocalNotaFiscalSaidaTransmission,
} from '@/src/features/nota-fiscal-saida/data/nota-fiscal-saida-db';
import { buildNotaFiscalSaidaAggregateKey } from '@/src/features/nota-fiscal-saida/data/nota-fiscal-saida-outbox';
import type {
  LocalNotaFiscalSaidaConference,
  LocalNotaFiscalSaidaItem,
} from '@/src/features/nota-fiscal-saida/types';
import { parseSingleParam } from '@/src/features/nota-fiscal-saida/utils';
import { FeatureScreenLayout } from '@/src/features/shared/components/feature-screen-layout';
import { OperationalFab } from '@/src/features/shared/operational-entry/components/operational-fab';
import { TransmissionHeader } from '@/src/features/shared/operational-entry/components/transmission-header';
import { getProductCatalogLastSyncedAt } from '@/src/features/shared/products/data/product-catalog-db';
import { enqueuePendingSyncOutbox } from '@/src/features/sync/services/sync-enqueue.service';
import { useTransmissionDataRefresh } from '@/src/features/transmission/services/transmission-data-events';
import { subscribeToTransmissionJobChanges } from '@/src/features/transmission/services/transmission-job-events';
import { spacing, typography } from '@/src/theme/tokens';
import { useAppTheme, useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';

function deriveErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Não foi possível carregar os itens da NF Saída.';
}

export function NotaFiscalSaidaItemsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ conferenceId?: string | string[] }>();
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const currentUser = useAuthStore((state) => state.currentUser);
  const currentStoreId = useAuthStore((state) => state.currentStoreId);
  const conferenceId = parseSingleParam(params.conferenceId).trim();

  const [conference, setConference] = useState<LocalNotaFiscalSaidaConference | null>(null);
  const [items, setItems] = useState<LocalNotaFiscalSaidaItem[]>([]);
  const [catalogLastSyncedAt, setCatalogLastSyncedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [isPreparingTransmission, setIsPreparingTransmission] = useState(false);
  const [transmissionError, setTransmissionError] = useState<string | null>(null);

  const refreshItems = useCallback(async () => {
    if (!currentUser || !currentStoreId || !conferenceId) {
      setConference(null);
      setItems([]);
      setCatalogLastSyncedAt(null);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const [nextConference, nextItems, lastSyncedAt] = await Promise.all([
        getLocalNotaFiscalSaidaConference({
          id: conferenceId,
          userId: currentUser.id,
          storeId: currentStoreId,
        }),
        listLocalNotaFiscalSaidaItems({
          conferenceId,
          userId: currentUser.id,
          storeId: currentStoreId,
        }),
        getProductCatalogLastSyncedAt(currentUser.id, currentStoreId),
      ]);

      setConference(nextConference);
      setItems(nextConference ? nextItems : []);
      setCatalogLastSyncedAt(lastSyncedAt);
    } catch (error) {
      setConference(null);
      setItems([]);
      setLoadError(deriveErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [conferenceId, currentStoreId, currentUser]);

  useFocusEffect(
    useCallback(() => {
      void refreshItems();
    }, [refreshItems]),
  );
  useTransmissionDataRefresh('outgoing_invoice', refreshItems);

  useEffect(
    () => subscribeToTransmissionJobChanges(() => void refreshItems()),
    [refreshItems],
  );

  const canTransmit =
    conference != null &&
    ((conference.syncStatus === 'pending' && conference.pendingItemCount > 0) ||
      ['error_temporary', 'error_permanent'].includes(conference.syncStatus));

  async function handleTransmit() {
    if (
      !currentUser ||
      !currentStoreId ||
      !conference ||
      !canTransmit ||
      isPreparingTransmission
    ) {
      return;
    }

    try {
      setIsPreparingTransmission(true);
      setTransmissionError(null);
      const prepared = await prepareLocalNotaFiscalSaidaTransmission({
        userId: currentUser.id,
        storeId: currentStoreId,
        conferenceId: conference.id,
      });
      await refreshItems();

      if (prepared.eventCount === 0) {
        throw new Error('Esta Conferência de NF Saída não possui itens pendentes para transmitir.');
      }

      await enqueuePendingSyncOutbox({
        userId: currentUser.id,
        storeId: currentStoreId,
        eventTypePrefix: 'outgoing_invoice.',
        aggregateKeyPrefix: buildNotaFiscalSaidaAggregateKey(conference.id),
        scope: 'outgoing_invoice.push',
        triggerSource: 'manual_outgoing_invoice_items',
      });
      await refreshItems();
    } catch (error) {
      setTransmissionError(deriveErrorMessage(error));
      await refreshItems();
    } finally {
      setIsPreparingTransmission(false);
    }
  }

  function openCollection(item?: LocalNotaFiscalSaidaItem) {
    if (!conference) return;

    router.push({
      pathname: '/saida-coleta' as Href,
      params: {
        conferenceId: conference.id,
        ...(item ? { itemId: item.id } : {}),
      },
    } as Href);
  }

  function handleRemoveItem(item: LocalNotaFiscalSaidaItem) {
    if (!currentUser || !currentStoreId || !conference || deletingItemId) return;

    Alert.alert(
      'Excluir item',
      `Deseja excluir o item ${item.productId} - ${item.productDescription} desta NF Saída?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                setDeletingItemId(item.id);
                await deleteLocalNotaFiscalSaidaItem({
                  id: item.id,
                  conferenceId: conference.id,
                  userId: currentUser.id,
                  storeId: currentStoreId,
                });
                setItems((current) => current.filter((entry) => entry.id !== item.id));
                await refreshItems();
              } catch (error) {
                Alert.alert('Erro', deriveErrorMessage(error));
              } finally {
                setDeletingItemId(null);
              }
            })();
          },
        },
      ],
    );
  }

  if (!currentUser || !currentStoreId || !conferenceId) {
    return (
      <FeatureScreenLayout onBackPress={() => router.back()} title="NF SAÍDA">
        <View style={styles.invalidState}>
          <Text style={styles.invalidTitle}>Não foi possível abrir a Nota Fiscal.</Text>
          <Text style={styles.invalidText}>Volte e selecione novamente uma NF Saída válida.</Text>
        </View>
      </FeatureScreenLayout>
    );
  }

  const listHeader = conference ? (
    <View style={styles.headerWrap}>
      <TransmissionHeader
        currentStoreLabel={`Senha da Nota Fiscal Saída: ${conference.invoicePassword}`}
        lastSyncedAt={catalogLastSyncedAt}
        transmitButtonDisabled={!canTransmit || isPreparingTransmission}
        transmitButtonLabel="TRANSMITIR"
        transmitButtonLoading={isPreparingTransmission}
        onTransmit={() => void handleTransmit()}
      />
      {transmissionError ? (
        <Text style={styles.transmissionError}>{transmissionError}</Text>
      ) : null}
      <Text style={styles.itemSummary}>
        {items.length} {items.length === 1 ? 'item coletado' : 'itens coletados'}
      </Text>
    </View>
  ) : null;

  return (
    <FeatureScreenLayout
      contentContainerStyle={styles.body}
      onBackPress={() => router.back()}
      padded={false}
      title="NF SAÍDA"
    >
      <FlatList
        contentContainerStyle={styles.listContent}
        data={items}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={theme.colors.brand.primaryStrong} size="large" />
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                {loadError || !conference ? 'Não foi possível carregar a Nota Fiscal' : 'Nenhum item coletado'}
              </Text>
              <Text style={styles.emptyText}>
                {loadError ??
                  (!conference
                    ? 'A NF Saída selecionada não está disponível nesta loja.'
                    : 'Use o botão + para iniciar a coleta de produtos desta NF Saída.')}
              </Text>
            </View>
          )
        }
        ListHeaderComponent={listHeader}
        renderItem={({ item }) => (
          <View style={styles.listItemWrap}>
            <NotaFiscalSaidaItemListItem
              conferenceSyncStatus={conference?.syncStatus ?? 'pending'}
              item={item}
              serverAckStatus={conference?.serverAckStatus ?? null}
              onDelete={handleRemoveItem}
              onPress={openCollection}
            />
          </View>
        )}
      />

      {conference ? (
        <OperationalFab onPress={() => openCollection()} />
      ) : null}
    </FeatureScreenLayout>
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
    headerWrap: {
      marginBottom: spacing.md,
      gap: spacing.md,
    },
    itemSummary: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
    },
    transmissionError: {
      ...typography.textStyles.caption,
      color: theme.colors.badge.error.text,
    },
    listItemWrap: {
      marginBottom: spacing.sm,
    },
    emptyState: {
      minHeight: 240,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.lg,
    },
    emptyTitle: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
      textAlign: 'center',
    },
    emptyText: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
      textAlign: 'center',
      maxWidth: 320,
    },
    invalidState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    invalidTitle: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
      textAlign: 'center',
    },
    invalidText: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
      textAlign: 'center',
    },
  });
