import { FontAwesome, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { type Href, useRouter } from 'expo-router';
import { useCallback, useDeferredValue, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Input } from '@/src/components/ui';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import { FeatureScreenLayout } from '@/src/features/shared/components/feature-screen-layout';
import { OperationalFab } from '@/src/features/shared/operational-entry/components/operational-fab';
import {
  exportOperationalRoutineTxt,
} from '@/src/features/shared/operational-export/services/operational-txt-export.service';
import { TransmissionHeader } from '@/src/features/shared/operational-entry/components/transmission-header';
import { formatPtBrCount } from '@/src/features/shared/text/pt-br';
import { enqueuePendingSyncOutbox } from '@/src/features/sync/services/sync-enqueue.service';
import { useTransmissionDataRefresh } from '@/src/features/transmission/services/transmission-data-events';
import {
  countLocalConsumoEntries,
  getConsumoCatalogLastSyncedAt,
  listLocalConsumoEntries,
  listLocalConsumptionReasons,
  removeLocalConsumoEntry,
} from '@/src/features/consumo/data/consumo-db';
import { ConsumoListItem } from '@/src/features/consumo/components/consumo-list-item';
import { ConsumoReasonModal } from '@/src/features/consumo/components/consumo-reason-modal';
import type { LocalConsumoEntry, LocalConsumptionReason } from '@/src/features/consumo/types';
import {
  countLocalWriteOffEntries,
  listLocalWriteOffReasons,
  listLocalWriteOffEntries,
  removeLocalWriteOffEntry,
} from '@/src/features/shared/stock-write-off/data/stock-write-off-db';
import { STOCK_WRITE_OFFS, type StockWriteOffRoutine } from '@/src/features/shared/stock-write-off/constants';
import { spacing, typography } from '@/src/theme/tokens';
import { useAppTheme, useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';

const PAGE_SIZE = 80;

function deriveErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Não foi possível concluir a operação.';
}

export function ConsumoScreen({ writeOffRoutine }: { writeOffRoutine?: StockWriteOffRoutine }) {
  const writeOff = writeOffRoutine ? STOCK_WRITE_OFFS[writeOffRoutine] : null;
  const title = writeOff?.label ?? 'Consumo';
  const routine = writeOffRoutine ?? 'consumption';
  const slug = writeOff?.slug ?? 'consumo';
  const router = useRouter();
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const currentUser = useAuthStore((state) => state.currentUser);
  const currentStoreId = useAuthStore((state) => state.currentStoreId);
  const currentStore = useAuthStore((state) => state.currentStore);

  const [entries, setEntries] = useState<LocalConsumoEntry[]>([]);
  const [reasons, setReasons] = useState<LocalConsumptionReason[]>([]);
  const [catalogLastSyncedAt, setCatalogLastSyncedAt] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isExportingEntries, setIsExportingEntries] = useState(false);
  const [isSyncingEntries, setIsSyncingEntries] = useState(false);
  const [reasonModalVisible, setReasonModalVisible] = useState(false);
  const [selectedReasonId, setSelectedReasonId] = useState<number | null>(null);
  const currentOffsetRef = useRef(0);
  const hasMoreRef = useRef(true);
  const currentSearchRef = useRef('');

  const loadEntriesPage = useCallback(
    async (mode: 'reset' | 'append') => {
      if (!currentUser || !currentStoreId) {
        setEntries([]);
        setReasons([]);
        setCatalogLastSyncedAt(null);
        setTotalCount(0);
        setIsLoading(false);
        setIsLoadingMore(false);
        return;
      }

      const offset = mode === 'reset' ? 0 : currentOffsetRef.current;
      if (mode === 'append' && !hasMoreRef.current) {
        return;
      }

      if (mode === 'reset') {
        setIsLoading(true);
      } else {
        setIsLoadingMore(true);
      }

      try {
        const scope = {
          userId: currentUser.id,
          storeId: currentStoreId,
          search: currentSearchRef.current,
        };
        const page = { ...scope, limit: PAGE_SIZE, offset };
        const [nextEntries, nextTotalCount, nextReasons, nextCatalogLastSyncedAt] =
          await Promise.all([
            writeOffRoutine ? listLocalWriteOffEntries(writeOffRoutine, page) : listLocalConsumoEntries(page),
            writeOffRoutine ? countLocalWriteOffEntries(writeOffRoutine, scope) : countLocalConsumoEntries(scope),
            mode === 'reset'
              ? (writeOffRoutine ? listLocalWriteOffReasons(writeOffRoutine) : listLocalConsumptionReasons())
              : Promise.resolve<LocalConsumptionReason[] | null>(null),
            mode === 'reset'
              ? getConsumoCatalogLastSyncedAt(currentUser.id, currentStoreId)
              : Promise.resolve(null),
          ]);

        if (mode === 'reset') {
          const resolvedReasons = nextReasons ?? [];
          setReasons(resolvedReasons);
          setCatalogLastSyncedAt(nextCatalogLastSyncedAt);
          setSelectedReasonId((current) =>
            current != null && resolvedReasons.some((reason) => reason.id === current)
              ? current
              : resolvedReasons[0]?.id ?? null,
          );
        }

        setTotalCount(nextTotalCount);
        currentOffsetRef.current = offset + nextEntries.length;
        hasMoreRef.current = currentOffsetRef.current < nextTotalCount;
        setEntries((current) => (mode === 'reset' ? nextEntries : [...current, ...nextEntries]));
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [currentStoreId, currentUser, writeOffRoutine],
  );

  const resetAndReloadEntries = useCallback(async () => {
    currentOffsetRef.current = 0;
    hasMoreRef.current = true;
    await loadEntriesPage('reset');
  }, [loadEntriesPage]);
  useTransmissionDataRefresh(routine, resetAndReloadEntries);

  useFocusEffect(
    useCallback(() => {
      currentSearchRef.current = deferredSearch.trim();
      currentOffsetRef.current = 0;
      hasMoreRef.current = true;
      void loadEntriesPage('reset');
    }, [deferredSearch, loadEntriesPage]),
  );

  const handleLoadMore = useCallback(() => {
    if (isLoading || isLoadingMore || !hasMoreRef.current) {
      return;
    }

    void loadEntriesPage('append');
  }, [isLoading, isLoadingMore, loadEntriesPage]);

  async function handleTransmit(triggerSource: string) {
    if (!currentUser || !currentStoreId) return;

    try {
      setIsSyncingEntries(true);

      const result = await enqueuePendingSyncOutbox({
        userId: currentUser.id,
        storeId: currentStoreId,
        eventTypePrefix: `${routine}.`,
        scope: `${routine}.push`,
        triggerSource,
        batchLimit: 100,
      });

      await resetAndReloadEntries();

      if (result.eventCount === 0) {
        Alert.alert(
          'Sem pendências',
          `Não há pendências de ${title.toLowerCase()} para transmitir na loja atual.`,
        );
        return;
      }

      if (result.temporaryErrors > 0 || result.permanentErrors > 0) {
        Alert.alert(
          'Transmissão concluída com pendências',
          `Processados: ${result.processed}. Conciliados: ${result.duplicates}. Temporários: ${result.temporaryErrors}. Permanentes: ${result.permanentErrors}.`,
        );
      }
    } catch (error) {
      Alert.alert('Erro', deriveErrorMessage(error));
      await resetAndReloadEntries();
    } finally {
      setIsSyncingEntries(false);
    }
  }

  async function handleExport() {
    if (!currentUser || !currentStoreId) {
      Alert.alert('Exportação indisponível', 'Selecione a loja atual antes de exportar o TXT.');
      return;
    }

    try {
      setIsExportingEntries(true);
      const result = await exportOperationalRoutineTxt({
        routineKey: slug,
        userId: currentUser.id,
        storeId: currentStoreId,
      });

      Alert.alert(
        'TXT exportado',
        `${formatPtBrCount(result.recordCount, 'registro exportado', 'registros exportados')} em ${result.fileName}.`,
      );
    } catch (error) {
      Alert.alert('Erro', deriveErrorMessage(error));
    } finally {
      setIsExportingEntries(false);
    }
  }

  function handleOpenReasonModal() {
    if (!currentStoreId) {
      Alert.alert(
        'Loja atual não definida',
        `Sincronize o app e escolha a loja atual na Home ou em Configurações antes de lançar ${title.toLowerCase()}.`,
      );
      return;
    }

    if (reasons.length === 0) {
      Alert.alert(
        writeOff ? 'Motivos indisponíveis' : 'Tipos indisponíveis',
        writeOff
          ? `Sincronize o app para receber os motivos de ${slug}.`
          : 'Não há tipos de consumo sincronizados para esta base local.',
      );
      return;
    }

    setSelectedReasonId((current) => current ?? reasons[0]?.id ?? null);
    setReasonModalVisible(true);
  }

  function handleConfirmReason() {
    if (!currentStoreId || !selectedReasonId) {
      Alert.alert(writeOff ? 'Motivo obrigatório' : 'Tipo obrigatório', writeOff
        ? `Selecione o motivo de ${slug} antes de continuar.`
        : 'Selecione o tipo de consumo antes de continuar.');
      return;
    }

    setReasonModalVisible(false);
    router.push({
      pathname: `/${slug}-collect`,
      params: {
        storeId: String(currentStoreId),
        reasonId: String(selectedReasonId),
      },
    } as Href);
  }

  const handleRemoveEntry = useCallback((entry: LocalConsumoEntry) => {
    void (async () => {
      try {
        if (writeOffRoutine) {
          await removeLocalWriteOffEntry(writeOffRoutine, entry.eventId);
        } else {
          await removeLocalConsumoEntry(entry.eventId);
        }
        await resetAndReloadEntries();
      } catch (error) {
        Alert.alert('Erro', deriveErrorMessage(error));
      }
    })();
  }, [writeOffRoutine, resetAndReloadEntries]);

  const renderEntry = useCallback(
    ({ item }: { item: LocalConsumoEntry }) => (
      <View style={styles.listItemWrap}>
        <ConsumoListItem entry={item} onRemove={handleRemoveEntry} writeOffRoutine={writeOffRoutine} />
      </View>
    ),
    [handleRemoveEntry, styles.listItemWrap, writeOffRoutine],
  );

  const listHeader = (
    <View style={styles.headerWrap}>
      <TransmissionHeader
        currentStoreLabel={
          currentStore
            ? `Loja atual: ${currentStore.id} - ${currentStore.description}`
            : 'Loja atual: nenhuma loja sincronizada'
        }
        exportButtonDisabled={isLoading || isExportingEntries || totalCount === 0}
        exportButtonLoading={isExportingEntries}
        lastSyncedAt={catalogLastSyncedAt}
        onExport={() => {
          void handleExport();
        }}
        transmitButtonLoading={isSyncingEntries}
        onTransmit={() => {
          void handleTransmit('manual');
        }}
      />

      <Input
        autoCapitalize="characters"
        autoCorrect={false}
        containerStyle={styles.searchField}
        label="Filtrar lançamentos"
        leftSlot={<FontAwesome color={theme.colors.text.muted} name="search" size={16} />}
        placeholder="Código, descrição, EAN ou tipo"
        returnKeyType="search"
        value={searchQuery}
        onChangeText={setSearchQuery}
      />

      <Text style={styles.searchSummary}>
        {searchQuery.trim()
          ? `Exibindo ${entries.length} de ${formatPtBrCount(totalCount, 'lançamento filtrado', 'lançamentos filtrados')}`
          : `Exibindo ${entries.length} de ${formatPtBrCount(totalCount, 'lançamento', 'lançamentos')}`}
      </Text>
    </View>
  );

  return (
    <>
      <FeatureScreenLayout
        contentContainerStyle={styles.body}
        onBackPress={() => router.back()}
        padded={false}
        title={title}
      >
        <FlatList
          contentContainerStyle={styles.listContent}
          data={entries}
          initialNumToRender={18}
          keyExtractor={(item) => item.eventId}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            isLoading ? (
              <View style={styles.emptyState}>
                <ActivityIndicator color={theme.colors.brand.primaryStrong} size="large" />
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>
                  {currentStore
                    ? searchQuery.trim()
                      ? 'Nenhum lançamento encontrado'
                      : `Nenhum lançamento de ${title.toLowerCase()}`
                    : 'Selecione a loja na sincronização'}
                </Text>
                <Text style={styles.emptyText}>
                  {currentStore
                    ? searchQuery.trim()
                      ? 'Nenhum lançamento corresponde ao filtro informado.'
                      : `Use o botão + para escolher ${writeOff ? 'o motivo' : 'o tipo'} e iniciar um novo lançamento.`
                    : 'Sincronize pela Home ou pelas Configurações para definir a loja atual.'}
                </Text>
              </View>
            )
          }
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator color={theme.colors.brand.primaryStrong} size="small" />
              </View>
            ) : null
          }
          ListHeaderComponent={listHeader}
          maxToRenderPerBatch={24}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.45}
          removeClippedSubviews
          renderItem={renderEntry}
          windowSize={10}
        />

        <OperationalFab onPress={handleOpenReasonModal} />
      </FeatureScreenLayout>

      <ConsumoReasonModal
        writeOffRoutine={writeOffRoutine}
        reasons={reasons}
        selectedReasonId={selectedReasonId}
        visible={reasonModalVisible}
        onClose={() => {
          setReasonModalVisible(false);
        }}
        onConfirm={handleConfirmReason}
        onSelectReason={setSelectedReasonId}
      />

      <Modal animationType="fade" transparent visible={isSyncingEntries}>
        <View style={styles.modalOverlay}>
          <View style={styles.progressCard}>
            <MaterialIcons color={theme.colors.brand.primaryStrong} name="phonelink-ring" size={50} />
            <Text style={styles.progressTitle}>Transmitindo...</Text>
            <Text style={styles.progressText}>Transmitindo dados, aguarde!</Text>
          </View>
        </View>
      </Modal>
    </>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    body: {
      flex: 1,
    },
    listContent: {
      paddingHorizontal: 16,
      paddingTop: 18,
      paddingBottom: 124,
    },
    headerWrap: {
      marginBottom: spacing.md,
      gap: spacing.sm,
    },
    searchField: {
      marginTop: spacing.xs,
    },
    searchSummary: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
    },
    listItemWrap: {
      marginBottom: 12,
    },
    emptyState: {
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 240,
      paddingHorizontal: spacing.lg,
      gap: spacing.xs,
    },
    emptyTitle: {
      color: theme.colors.text.primary,
      fontSize: 18,
      lineHeight: 24,
      fontWeight: '700',
      textAlign: 'center',
    },
    emptyText: {
      color: theme.colors.text.muted,
      fontSize: 13,
      lineHeight: 18,
      textAlign: 'center',
      maxWidth: 300,
    },
    footerLoader: {
      paddingVertical: spacing.md,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: theme.colors.overlay.strong,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 25,
    },
    progressCard: {
      width: '100%',
      maxWidth: 320,
      backgroundColor: theme.colors.background.surface,
      borderRadius: 20,
      padding: 35,
      alignItems: 'center',
    },
    progressTitle: {
      marginTop: 8,
      marginBottom: 5,
      textAlign: 'center',
      fontWeight: '700',
      fontSize: 20,
      color: theme.colors.text.primary,
    },
    progressText: {
      color: theme.colors.text.secondary,
      marginBottom: 5,
      textAlign: 'center',
    },
  });
