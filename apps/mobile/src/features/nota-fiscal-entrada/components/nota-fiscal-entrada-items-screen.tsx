import { useFocusEffect } from "@react-navigation/native";
import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Card } from "@/src/components/ui";
import { useAuthStore } from "@/src/features/auth/store/use-auth-store";
import { NotaFiscalEntradaItemListItem } from "@/src/features/nota-fiscal-entrada/components/nota-fiscal-entrada-item-list-item";
import {
  deleteLocalNotaFiscalEntradaItem,
  getLocalNotaFiscalEntradaConference,
  listLocalNotaFiscalEntradaItems,
  prepareLocalNotaFiscalEntradaTransmission,
} from "@/src/features/nota-fiscal-entrada/data/nota-fiscal-entrada-db";
import { buildNotaFiscalEntradaAggregateKey } from "@/src/features/nota-fiscal-entrada/data/nota-fiscal-entrada-outbox";
import type {
  LocalNotaFiscalEntradaConference,
  LocalNotaFiscalEntradaItem,
} from "@/src/features/nota-fiscal-entrada/types";
import { isNotaFiscalEntradaRetransmittable } from "@/src/features/nota-fiscal-entrada/transmission";
import { parseSingleIncomingInvoiceParam } from "@/src/features/nota-fiscal-entrada/utils";
import { FeatureScreenLayout } from "@/src/features/shared/components/feature-screen-layout";
import { OperationalFab } from "@/src/features/shared/operational-entry/components/operational-fab";
import { TransmissionHeader } from "@/src/features/shared/operational-entry/components/transmission-header";
import { getProductCatalogLastSyncedAt } from "@/src/features/shared/products/data/product-catalog-db";
import { enqueuePendingSyncOutbox } from "@/src/features/sync/services/sync-enqueue.service";
import { useTransmissionDataRefresh } from "@/src/features/transmission/services/transmission-data-events";
import { subscribeToTransmissionJobChanges } from "@/src/features/transmission/services/transmission-job-events";
import { spacing, typography } from "@/src/theme/tokens";
import {
  useAppTheme,
  useThemedStyles,
  type AppTheme,
} from "@/src/theme/theme-provider";

function deriveErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Não foi possível carregar os itens da NF Entrada.";
}

export function NotaFiscalEntradaItemsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ conferenceId?: string | string[] }>();
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const currentUser = useAuthStore((state) => state.currentUser);
  const currentStoreId = useAuthStore((state) => state.currentStoreId);
  const conferenceId = parseSingleIncomingInvoiceParam(
    params.conferenceId,
  ).trim();
  const [conference, setConference] =
    useState<LocalNotaFiscalEntradaConference | null>(null);
  const [items, setItems] = useState<LocalNotaFiscalEntradaItem[]>([]);
  const [catalogLastSyncedAt, setCatalogLastSyncedAt] = useState<string | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [isPreparingTransmission, setIsPreparingTransmission] = useState(false);
  const [transmissionError, setTransmissionError] = useState<string | null>(
    null,
  );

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
        getLocalNotaFiscalEntradaConference({
          id: conferenceId,
          userId: currentUser.id,
          storeId: currentStoreId,
        }),
        listLocalNotaFiscalEntradaItems({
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
  useTransmissionDataRefresh("incoming_invoice", refreshItems);

  useEffect(
    () => subscribeToTransmissionJobChanges(() => void refreshItems()),
    [refreshItems],
  );

  const canTransmit =
    conference != null && isNotaFiscalEntradaRetransmittable(conference);

  async function transmitConference() {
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
      const prepared = await prepareLocalNotaFiscalEntradaTransmission({
        userId: currentUser.id,
        storeId: currentStoreId,
        conferenceId: conference.id,
      });
      await refreshItems();
      if (prepared.eventCount === 0) {
        throw new Error(
          "Esta Conferência de NF Entrada não possui itens pendentes para transmitir.",
        );
      }

      await enqueuePendingSyncOutbox({
        userId: currentUser.id,
        storeId: currentStoreId,
        eventTypePrefix: "incoming_invoice.",
        aggregateKeyPrefix: buildNotaFiscalEntradaAggregateKey(conference.id),
        scope: "incoming_invoice.push",
        triggerSource: "manual_incoming_invoice_items",
      });
      await refreshItems();
    } catch (error) {
      setTransmissionError(deriveErrorMessage(error));
      await refreshItems();
    } finally {
      setIsPreparingTransmission(false);
    }
  }

  function openCollection(item?: LocalNotaFiscalEntradaItem) {
    if (!conference) return;
    router.push({
      pathname: "/entrada-coleta" as Href,
      params: {
        conferenceId: conference.id,
        ...(item ? { itemId: item.id } : {}),
      },
    } as Href);
  }

  function removeItem(item: LocalNotaFiscalEntradaItem) {
    if (!currentUser || !currentStoreId || !conference || deletingItemId)
      return;

    Alert.alert(
      "Excluir item",
      `Deseja excluir o item ${item.productId} - ${item.productDescription} desta NF Entrada?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                setDeletingItemId(item.id);
                await deleteLocalNotaFiscalEntradaItem({
                  id: item.id,
                  conferenceId: conference.id,
                  userId: currentUser.id,
                  storeId: currentStoreId,
                });
                setItems((current) =>
                  current.filter((entry) => entry.id !== item.id),
                );
                await refreshItems();
              } catch (error) {
                Alert.alert("Erro", deriveErrorMessage(error));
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
      <FeatureScreenLayout onBackPress={() => router.back()} title="NF ENTRADA">
        <View style={styles.invalidState}>
          <Text style={styles.invalidTitle}>
            Não foi possível abrir a Nota Fiscal.
          </Text>
          <Text style={styles.invalidText}>
            Volte e selecione novamente uma NF Entrada válida.
          </Text>
        </View>
      </FeatureScreenLayout>
    );
  }

  const listHeader = conference ? (
    <View style={styles.headerWrap}>
      <TransmissionHeader
        currentStoreLabel={`Senha da Nota Fiscal Entrada: ${conference.invoicePassword}`}
        lastSyncedAt={catalogLastSyncedAt}
        transmitButtonDisabled={!canTransmit || isPreparingTransmission}
        transmitButtonLabel="TRANSMITIR"
        transmitButtonLoading={isPreparingTransmission}
        onTransmit={() => void transmitConference()}
      />
      {transmissionError ? (
        <Text style={styles.transmissionError}>{transmissionError}</Text>
      ) : null}
    </View>
  ) : null;

  return (
    <FeatureScreenLayout
      contentContainerStyle={styles.body}
      onBackPress={() => router.back()}
      padded={false}
      title="NF ENTRADA"
    >
      <FlatList
        contentContainerStyle={styles.listContent}
        data={items}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator
                color={theme.colors.brand.primaryStrong}
                size="large"
              />
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                {loadError || !conference
                  ? "Não foi possível carregar a Nota Fiscal"
                  : "Nenhum item coletado"}
              </Text>
              <Text style={styles.emptyText}>
                {loadError ??
                  (!conference
                    ? "A NF Entrada selecionada não está disponível nesta loja."
                    : "Use o botão + para iniciar a coleta de produtos desta NF Entrada.")}
              </Text>
            </View>
          )
        }
        ListHeaderComponent={listHeader}
        renderItem={({ item }) => (
          <View style={styles.listItemWrap}>
            <NotaFiscalEntradaItemListItem
              conferenceSyncStatus={
                item.transmissionEventId &&
                item.transmissionEventId !== conference?.currentEventId
                  ? "sent"
                  : (conference?.syncStatus ?? "pending")
              }
              item={item}
              serverAckStatus={conference?.serverAckStatus ?? null}
              onDelete={removeItem}
              onPress={openCollection}
            />
          </View>
        )}
      />
      {conference ? <OperationalFab onPress={() => openCollection()} /> : null}
    </FeatureScreenLayout>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    body: { flex: 1 },
    listContent: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.lg,
      paddingBottom: 112,
    },
    headerWrap: { marginBottom: spacing.md, gap: spacing.md },
    headerCard: { gap: spacing.xxs },
    headerEyebrow: {
      ...typography.textStyles.caption,
      color: theme.colors.brand.primaryStrong,
    },
    headerTitle: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
    },
    headerText: {
      ...typography.textStyles.caption,
      color: theme.colors.text.secondary,
    },
    headerHelper: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
    },
    transmissionError: {
      ...typography.textStyles.caption,
      color: theme.colors.badge.error.text,
    },
    listItemWrap: { marginBottom: spacing.sm },
    emptyState: {
      minHeight: 240,
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.xs,
      paddingHorizontal: spacing.lg,
    },
    emptyTitle: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
      textAlign: "center",
    },
    emptyText: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
      textAlign: "center",
    },
    invalidState: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.xs,
    },
    invalidTitle: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
      textAlign: "center",
    },
    invalidText: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
      textAlign: "center",
    },
  });
