import { FontAwesome } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button, Card } from '@/src/components/ui';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import {
  createLocalConsumoEntry,
  getConsumoCollectedBalanceByProductAndReason,
  getLocalConsumoCatalogProductById,
  getLocalConsumptionReasonById,
  listLocalConsumptionReasons,
  searchLocalConsumoCatalog,
} from '@/src/features/consumo/data/consumo-db';
import { ConsumoReasonModal } from '@/src/features/consumo/components/consumo-reason-modal';
import type {
  ConsumoMovementType,
  LocalConsumoCatalogProduct,
  LocalConsumptionReason,
} from '@/src/features/consumo/types';
import { pullWriteOffBalance } from '@/src/features/mobile-sync/api/mobile-sync-api';
import {
  createLocalWriteOffEntry,
  getPendingWriteOffBalance,
  listLocalWriteOffReasons,
} from '@/src/features/shared/stock-write-off/data/stock-write-off-db';
import { STOCK_WRITE_OFFS, type StockWriteOffRoutine } from '@/src/features/shared/stock-write-off/constants';
import { currentWriteOffMovementDate } from '@/src/features/shared/stock-write-off/movement-date';
import { useTransmissionDataRefresh } from '@/src/features/transmission/services/transmission-data-events';
import { enqueueAutomaticPendingSyncOutbox } from '@/src/features/sync/services/sync-enqueue.service';
import { FeatureScreenLayout } from '@/src/features/shared/components/feature-screen-layout';
import { ProductLookupField } from '@/src/features/shared/products/components/product-lookup-field';
import { useProductScanStore } from '@/src/features/shared/products/store/use-product-scan-store';
import {
  playOperationalErrorAsync,
  playOperationalSuccessAsync,
  warmupOperationalFeedbackAsync,
} from '@/src/features/shared/services/operational-feedback.service';
import { MovementMetricField } from '@/src/features/shared/stock-movement/components/movement-metric-field';
import {
  QuantityInput,
  quantityNumberToCanonical,
} from '@/src/features/shared/quantity-input';
import { MovementTypeToggle } from '@/src/features/shared/stock-movement/components/movement-type-toggle';
import { useQuantityDecimalRevalidation } from '@/src/features/shared/stock-movement/hooks/use-quantity-decimal-revalidation';
import {
  formatCurrency,
  formatDisplayNumber,
  parseInputNumber,
} from '@/src/features/shared/stock-movement/utils';
import { useAppTheme, useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';
import { radii, spacing, typography } from '@/src/theme/tokens';

function parseStoreId(rawValue: string | string[] | undefined) {
  const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseReasonId(rawValue: string | string[] | undefined) {
  const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function resolveExactMatch(
  query: string,
  products: LocalConsumoCatalogProduct[],
): LocalConsumoCatalogProduct | null {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return null;

  return (
    products.find((product) => product.barcode?.trim() === normalizedQuery) ??
    products.find((product) => String(product.id) === normalizedQuery) ??
    products.find(
      (product) => product.description.trim().toLowerCase() === normalizedQuery,
    ) ??
    null
  );
}

export function ConsumoCollectScreen({ writeOffRoutine }: { writeOffRoutine?: StockWriteOffRoutine }) {
  const writeOff = writeOffRoutine ? STOCK_WRITE_OFFS[writeOffRoutine] : null;
  const title = writeOff?.label ?? 'Consumo';
  const routine = writeOffRoutine ?? 'consumption';
  const slug = writeOff?.slug ?? 'consumo';
  const reasonLabel = writeOff ? `motivo de ${slug}` : 'tipo de consumo';
  const router = useRouter();
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{
    reasonId?: string | string[];
    storeId?: string | string[];
  }>();
  const parsedStoreId = parseStoreId(params.storeId);
  const parsedReasonId = parseReasonId(params.reasonId);
  const currentUser = useAuthStore((state) => state.currentUser);
  const currentStoreId = useAuthStore((state) => state.currentStoreId);
  const autoTransmitEnabled = useAuthStore((state) => state.autoTransmitEnabled);
  const quantityAutoDecimalShift = useAuthStore(
    (state) => state.quantityAutoDecimalShift,
  );
  const consumeSelection = useProductScanStore((state) => state.consumeSelection);
  const consumeLookupFailure = useProductScanStore((state) => state.consumeLookupFailure);

  const inputRef = useRef<TextInput>(null);
  const quantityInputRef = useRef<TextInput>(null);
  const packageCountInputRef = useRef<TextInput>(null);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [availableReasons, setAvailableReasons] = useState<LocalConsumptionReason[]>([]);
  const [selectedReasonId, setSelectedReasonId] = useState<number | null>(parsedReasonId);
  const [selectedReason, setSelectedReason] = useState<LocalConsumptionReason | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<LocalConsumoCatalogProduct | null>(null);
  const [suggestions, setSuggestions] = useState<LocalConsumoCatalogProduct[]>([]);
  const [isSuggestionBoxVisible, setIsSuggestionBoxVisible] = useState(false);
  const [hasInteractedWithLookup, setHasInteractedWithLookup] = useState(false);
  const [movementType, setMovementType] = useState<ConsumoMovementType>('add');
  const [quantityInput, setQuantityInput] = useState('');
  const [packageCountInput, setPackageCountInput] = useState('1');
  const [collectedBalance, setCollectedBalance] = useState<number>(0);
  const [confirmedBalance, setConfirmedBalance] = useState<number | null>(null);
  const [balanceRevision, setBalanceRevision] = useState(0);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'warning' | 'error' | 'info'>('info');
  const [scannerLookupModalCode, setScannerLookupModalCode] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isReasonModalVisible, setIsReasonModalVisible] = useState(false);

  const storeId = writeOffRoutine ? currentStoreId : parsedStoreId ?? currentStoreId;
  const movementDate = writeOffRoutine ? currentWriteOffMovementDate() : null;
  const refreshWriteOffBalance = useCallback(() => {
    if (writeOffRoutine) setBalanceRevision((value) => value + 1);
  }, [writeOffRoutine]);
  useTransmissionDataRefresh(routine, refreshWriteOffBalance);
  const scanContextKey =
    storeId != null && selectedReasonId != null
      ? `${slug}:${storeId}:${selectedReasonId}`
      : '';

  const totalQuantity = useMemo(() => {
    const quantity = parseInputNumber(quantityInput);
    const packageCount = parseInputNumber(packageCountInput);
    const total = quantity * packageCount;
    return Number.isFinite(total) ? total : 0;
  }, [packageCountInput, quantityInput]);

  const handleInvalidQuantityForSelectedProduct = useCallback((message: string) => {
    setNoticeTone('warning');
    setNoticeMessage(message);
  }, []);

  useQuantityDecimalRevalidation({
    enabled: selectedProduct != null,
    allowDecimal: selectedProduct?.decimalAllowed ?? false,
    quantityInput,
    setQuantityInput,
    onInvalid: handleInvalidQuantityForSelectedProduct,
  });

  const dismissSuggestions = useCallback(() => {
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = null;
    }
    setIsSuggestionBoxVisible(false);
    Keyboard.dismiss();
    inputRef.current?.blur();
  }, []);

  const openScanner = useCallback(() => {
    if (!storeId || !selectedReasonId) {
      setNoticeTone('warning');
      setNoticeMessage(`Selecione a loja e o ${reasonLabel} antes de abrir o leitor.`);
      void playOperationalErrorAsync();
      return;
    }

    dismissSuggestions();
    router.push({
      pathname: `/${slug}-scan`,
      params: {
        reasonId: String(selectedReasonId),
        storeId: String(storeId),
      },
    } as Href);
  }, [dismissSuggestions, reasonLabel, router, selectedReasonId, slug, storeId]);

  useEffect(() => {
    void warmupOperationalFeedbackAsync();

    return () => {
      if (blurTimeoutRef.current) {
        clearTimeout(blurTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadReason() {
      const reasons = await (writeOffRoutine ? listLocalWriteOffReasons(writeOffRoutine) : listLocalConsumptionReasons());
      const reason = writeOffRoutine
        ? reasons.find((item) => item.id === selectedReasonId) ?? null
        : selectedReasonId ? await getLocalConsumptionReasonById(selectedReasonId) : null;

      if (cancelled) {
        return;
      }

      setAvailableReasons(reasons);

      if (!selectedReasonId) {
        setSelectedReason(null);
        return;
      }

      setSelectedReason(reason);

      if (!reason && reasons.length > 0) {
        setSelectedReasonId(reasons[0].id);
      }
    }

    void loadReason();

    return () => {
      cancelled = true;
    };
  }, [writeOffRoutine, selectedReasonId]);

  useEffect(() => {
    let cancelled = false;

    async function loadSuggestions() {
      if (!storeId) {
        if (!cancelled) {
          setSuggestions([]);
        }
        return;
      }

      const nextSuggestions = await searchLocalConsumoCatalog({
        storeId,
        query: deferredQuery,
        limit: deferredQuery.trim() ? 15 : 8,
      });

      if (!cancelled) {
        setSuggestions(nextSuggestions);
      }
    }

    void loadSuggestions();

    return () => {
      cancelled = true;
    };
  }, [deferredQuery, storeId]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadCollectedBalance() {
      setConfirmedBalance(null);
      if (!currentUser || !storeId || !selectedReasonId || !selectedProduct) {
        setCollectedBalance(0);
        return;
      }

      const key = {
        userId: currentUser.id,
        storeId,
        reasonId: selectedReasonId,
        productId: selectedProduct.id,
      };
      if (writeOffRoutine) {
        setCollectedBalance(0);
        if (!movementDate) return;
        const pending = await getPendingWriteOffBalance(writeOffRoutine, { ...key, movementDate });
        if (cancelled) return;
        setCollectedBalance(pending);
        const confirmed = await pullWriteOffBalance(writeOffRoutine, {
          actorUserId: key.userId,
          storeId,
          productId: key.productId,
          reasonId: key.reasonId,
          movementDate,
        }, controller.signal);
        if (!cancelled) setConfirmedBalance(confirmed.quantity);
        return;
      }
      const balance = await getConsumoCollectedBalanceByProductAndReason(key);

      if (!cancelled) {
        setCollectedBalance(balance);
      }
    }

    void loadCollectedBalance().catch(() => {
      if (!cancelled) setConfirmedBalance(null);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [balanceRevision, currentUser, writeOffRoutine, movementDate, selectedProduct, selectedReasonId, storeId]);

  useFocusEffect(
    useCallback(() => {
      if (!storeId || !selectedReasonId) {
        return;
      }

      const lookupFailure = consumeLookupFailure(scanContextKey);
      if (lookupFailure) {
        setSelectedProduct(null);
        setHasInteractedWithLookup(true);
        setQuery(lookupFailure.scannedCode);
        setIsSuggestionBoxVisible(false);
        setNoticeMessage(null);
        setScannerLookupModalCode(lookupFailure.scannedCode);
        return;
      }

      const consumedSelection = consumeSelection(scanContextKey);
      if (!consumedSelection) {
        return;
      }
      const selection = consumedSelection;

      const resolvedStoreId = storeId;
      let cancelled = false;

      async function applyScannerSelection() {
        const product = await getLocalConsumoCatalogProductById(
          resolvedStoreId,
          selection.productId,
        );

        if (cancelled) {
          return;
        }

        if (!product) {
          setNoticeTone('warning');
          setNoticeMessage('Produto lido não foi encontrado na base local atual.');
          await playOperationalErrorAsync();
          return;
        }

        setSelectedProduct({
          ...product,
          barcode: selection.scannedCode.trim() || product.barcode,
        });
        setHasInteractedWithLookup(true);
        setQuery(
          selection.scannedCode.trim()
            ? selection.scannedCode
            : product.barcode?.trim()
              ? product.barcode
              : String(product.id),
        );
        setIsSuggestionBoxVisible(false);
        setNoticeTone('success');
        setNoticeMessage(
          selection.resolutionKind === 'weighted_barcode_internal_code'
            ? `Produto ${product.id} selecionado automaticamente a partir do código lido.`
            : `Produto ${product.id} selecionado automaticamente pela leitura.`,
        );

        if (selection.derivedQuantity != null && selection.derivedQuantity > 0) {
          setQuantityInput(
            quantityNumberToCanonical(
              selection.derivedQuantity,
              product.quantityScale,
            ),
          );
        }

        quantityInputRef.current?.focus();
      }

      void applyScannerSelection();

      return () => {
        cancelled = true;
      };
    }, [consumeLookupFailure, consumeSelection, scanContextKey, selectedReasonId, storeId]),
  );

  useEffect(() => {
    if (parsedReasonId != null) {
      setSelectedReasonId(parsedReasonId);
    }
  }, [parsedReasonId]);

  async function handleSubmitLookup() {
    const exactMatch = resolveExactMatch(query, suggestions);
    if (exactMatch) {
      setSelectedProduct(exactMatch);
      setQuery(exactMatch.barcode?.trim() ? exactMatch.barcode : String(exactMatch.id));
      setIsSuggestionBoxVisible(false);
      quantityInputRef.current?.focus();
      return;
    }

    setIsSuggestionBoxVisible(true);
    setNoticeTone('warning');
    setNoticeMessage('Nenhum produto compatível foi encontrado para o valor digitado.');
    await playOperationalErrorAsync();
  }

  async function handleSave() {
    if (!currentUser || !storeId || !selectedReason) {
      return;
    }

    if (!selectedProduct) {
      setNoticeTone('warning');
      setNoticeMessage('Selecione um produto antes de salvar o lançamento.');
      await playOperationalErrorAsync();
      return;
    }

    if (isSaving) {
      return;
    }

    const quantityValue = parseInputNumber(quantityInput);
    const packageCountValue = parseInputNumber(packageCountInput);
    const totalValue = quantityValue * packageCountValue;

    if (quantityValue <= 0 || packageCountValue <= 0 || totalValue <= 0) {
      setNoticeTone('warning');
      setNoticeMessage('Informe quantidade e embalagem válidas para salvar o lançamento.');
      await playOperationalErrorAsync();
      return;
    }

    try {
      setIsSaving(true);
      setNoticeMessage(null);

      const input = {
        userId: currentUser.id,
        storeId,
        reason: selectedReason,
        product: selectedProduct,
        movementType,
        quantityInput: quantityValue,
        packageCount: packageCountValue,
        totalQuantity: totalValue,
      };
      if (writeOffRoutine) {
        await createLocalWriteOffEntry(writeOffRoutine, { ...input, autoTransmit: autoTransmitEnabled });
      } else {
        await createLocalConsumoEntry(input);
      }

      await playOperationalSuccessAsync();

      let nextMessage = `Lançamento de ${title.toLowerCase()} salvo para o produto ${selectedProduct.id}.`;
      if (writeOffRoutine && movementType === 'remove' && confirmedBalance == null) {
        nextMessage += ' O saldo será validado na transmissão.';
      }

      if (autoTransmitEnabled) {
        enqueueAutomaticPendingSyncOutbox({
          userId: currentUser.id,
          storeId,
          eventTypePrefix: `${routine}.`,
          scope: `${routine}.push`,
        });
      } else {
        nextMessage = `${nextMessage} O lançamento ficou pendente para transmissão manual.`;
      }

      setQuery('');
      setSelectedProduct(null);
      setQuantityInput('');
      setPackageCountInput('1');
      setIsSuggestionBoxVisible(false);
      setNoticeTone('success');
      setNoticeMessage(nextMessage);
      inputRef.current?.focus();
    } catch (error) {
      setNoticeTone('error');
      setNoticeMessage(
        error instanceof Error
          ? error.message
          : `Não foi possível salvar o lançamento de ${title.toLowerCase()}.`,
      );
      await playOperationalErrorAsync();
    } finally {
      setIsSaving(false);
    }
  }

  if (!currentUser || !storeId || !selectedReasonId || !selectedReason) {
    return (
      <FeatureScreenLayout
        contentContainerStyle={styles.body}
        onBackPress={() => router.back()}
        padded={false}
        title={title}
      >
        <Text style={styles.noticeText}>Não foi possível abrir a coleta de {title.toLowerCase()}.</Text>
      </FeatureScreenLayout>
    );
  }

  return (
    <FeatureScreenLayout
      contentContainerStyle={styles.body}
      keyboardShouldPersistTaps="handled"
      onBackPress={() => router.back()}
      padded={false}
      scrollable
      title={title}
    >
      {isSuggestionBoxVisible ? (
        <Pressable onPress={dismissSuggestions} style={styles.suggestionsBackdrop} />
      ) : null}

      <Card style={styles.topCard} variant="muted">
        <View style={styles.topCardHeader}>
          <View style={styles.reasonBlock}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setIsReasonModalVisible(true);
              }}
              style={({ pressed }) => [
                styles.reasonSelect,
                pressed && styles.reasonSelectPressed,
              ]}
            >
              <View style={styles.reasonSelectContent}>
                <Text style={styles.reasonValue}>{selectedReason.description}</Text>
              </View>
              <FontAwesome color={theme.colors.text.muted} name="chevron-down" size={16} />
            </Pressable>
          </View>

          <Button
            label="Salvar"
            leftSlot={<FontAwesome color="white" name="save" size={18} />}
            loading={isSaving}
            style={styles.saveButton}
            onPress={() => {
              void handleSave();
            }}
          />
        </View>
      </Card>

      <Card style={styles.lookupCard}>
        <ProductLookupField
          ref={inputRef}
          onBlur={() => {
            blurTimeoutRef.current = setTimeout(() => {
              setIsSuggestionBoxVisible(false);
              blurTimeoutRef.current = null;
            }, 140);
          }}
          onCameraPress={openScanner}
          onChangeText={(value) => {
            setQuery(value);
            setSelectedProduct(null);
            setNoticeMessage(null);
            if (hasInteractedWithLookup || value.trim().length > 0) {
              setIsSuggestionBoxVisible(true);
            }
          }}
          onClear={() => {
            setQuery('');
            setSelectedProduct(null);
            setNoticeMessage(null);
            setIsSuggestionBoxVisible(hasInteractedWithLookup);
            inputRef.current?.focus();
          }}
          onFocus={() => {
            if (blurTimeoutRef.current) {
              clearTimeout(blurTimeoutRef.current);
              blurTimeoutRef.current = null;
            }
          }}
          onPressIn={() => {
            setHasInteractedWithLookup(true);
            setIsSuggestionBoxVisible(true);
          }}
          onSelectProduct={(product) => {
            setSelectedProduct(product);
            setHasInteractedWithLookup(true);
            setQuery(product.barcode?.trim() ? product.barcode : String(product.id));
            setNoticeMessage(null);
            setIsSuggestionBoxVisible(false);
            quantityInputRef.current?.focus();
          }}
          onSubmitEditing={() => {
            void handleSubmitLookup();
          }}
          selectedProductId={selectedProduct?.id ?? null}
          suggestions={suggestions}
          suggestionsVisible={isSuggestionBoxVisible}
          value={query}
        />
      </Card>

      <Card style={styles.formCard} variant="muted">
        <View style={styles.metricRow}>
          <QuantityInput
            allowDecimal={selectedProduct?.decimalAllowed ?? false}
            autoDecimalShift={quantityAutoDecimalShift}
            decimalScale={selectedProduct?.quantityScale ?? 0}
            inputRef={quantityInputRef}
            label="Quantidade"
            value={quantityInput}
            onValueChange={setQuantityInput}
            onSubmitEditing={() => {
              packageCountInputRef.current?.focus();
            }}
          />
          <QuantityInput
            allowDecimal={false}
            autoDecimalShift={quantityAutoDecimalShift}
            decimalScale={0}
            inputRef={packageCountInputRef}
            label="Embalagem"
            value={packageCountInput}
            onValueChange={setPackageCountInput}
            onSubmitEditing={() => {
              void handleSave();
            }}
          />
          <MovementMetricField
            editable={false}
            label="Total"
            value={totalQuantity > 0 ? formatDisplayNumber(totalQuantity) : '0'}
          />
        </View>

        <View style={styles.metricRow}>
          <MovementMetricField
            editable={false}
            label="Quantidade da caixa"
            value={
              selectedProduct?.packageQuantity != null
                ? formatDisplayNumber(selectedProduct.packageQuantity)
                : ''
            }
          />
          <MovementMetricField
            editable={false}
            label="Peso da caixa"
            value={
              selectedProduct?.grossWeight != null
                ? formatDisplayNumber(selectedProduct.grossWeight)
                : ''
            }
          />
        </View>

        <MovementTypeToggle value={movementType} onChange={setMovementType} />
      </Card>

      <View style={styles.productInfoWrap}>
        <Text style={styles.productName}>
          {selectedProduct?.description ?? 'Selecione um produto para salvar o lançamento.'}
        </Text>

        <Card style={styles.productInfoCard} variant="muted">
          <View style={styles.metricRow}>
            <MovementMetricField
              editable={false}
              label="Embalagem"
              value={
                selectedProduct?.packagingDescription
                  ? `${selectedProduct.packagingDescription}/${selectedProduct.packageQuantity ?? ''}`.trim()
                  : ''
              }
            />
            <MovementMetricField
              editable={false}
              label="Estoque"
              value={
                selectedProduct?.stockQuantity != null
                  ? formatDisplayNumber(selectedProduct.stockQuantity)
                  : ''
              }
            />
          </View>

          <View style={styles.metricRow}>
            <MovementMetricField
              editable={false}
              label="Preço de venda"
              value={formatCurrency(selectedProduct?.salePrice)}
            />
            <MovementMetricField
              editable={false}
              label="Preço de custo"
              value={formatCurrency(selectedProduct?.averageCostWithTax)}
            />
            <MovementMetricField
              editable={false}
              label={writeOffRoutine ? 'Pendente no app' : 'Coletados'}
              value={formatDisplayNumber(collectedBalance)}
            />
          </View>
          {writeOffRoutine && selectedProduct && movementDate ? (
            <MovementMetricField
              editable={false}
              label={`Saldo de ${slug} no VRMaster`}
              value={confirmedBalance == null ? 'Indisponível' : formatDisplayNumber(confirmedBalance)}
            />
          ) : null}
        </Card>
      </View>

      <Modal
        animationType="fade"
        statusBarTranslucent
        transparent
        visible={scannerLookupModalCode != null}
      >
        <View style={styles.lookupModalOverlay}>
          <View style={styles.lookupModalCard}>
            <Text style={styles.lookupModalEyebrow}>Leitor de código</Text>
            <Text style={styles.lookupModalTitle}>Produto não encontrado</Text>
            <Text style={styles.lookupModalMessage}>
              Produto não encontrado para o código informado.
            </Text>
            {scannerLookupModalCode ? (
              <Text style={styles.lookupModalCode}>Código lido: {scannerLookupModalCode}</Text>
            ) : null}

            <Button
              label="OK"
              style={styles.lookupModalAction}
              onPress={() => {
                setScannerLookupModalCode(null);
                inputRef.current?.focus();
              }}
            />
          </View>
        </View>
      </Modal>

      <ConsumoReasonModal
        writeOffRoutine={writeOffRoutine}
        reasons={availableReasons}
        selectedReasonId={selectedReasonId}
        visible={isReasonModalVisible}
        onClose={() => {
          setIsReasonModalVisible(false);
        }}
        onConfirm={() => {
          if (selectedReasonId == null) {
            setNoticeTone('warning');
            setNoticeMessage(`Selecione o ${reasonLabel} antes de continuar.`);
            return;
          }

          setIsReasonModalVisible(false);
        }}
        onSelectReason={(reasonId) => {
          setSelectedReasonId(reasonId);
          setNoticeMessage(null);
        }}
      />

      {noticeMessage ? (
        <View
          style={[
            styles.noticeBox,
            noticeTone === 'success'
              ? styles.noticeSuccess
              : noticeTone === 'warning'
                ? styles.noticeWarning
                : noticeTone === 'error'
                  ? styles.noticeError
                  : styles.noticeInfo,
          ]}
        >
          <Text style={styles.noticeText}>{noticeMessage}</Text>
        </View>
      ) : null}
    </FeatureScreenLayout>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    body: {
      position: 'relative',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.xl,
      gap: spacing.md,
    },
    suggestionsBackdrop: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 2,
    },
    topCard: {
      zIndex: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    topCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    reasonBlock: {
      flex: 1,
      gap: spacing.xxs,
    },
    reasonSelect: {
      minHeight: 60,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      backgroundColor: theme.colors.background.surface,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    reasonSelectPressed: {
      opacity: 0.92,
    },
    reasonSelectContent: {
      flex: 1,
      gap: spacing.xxs,
    },
    reasonValue: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
      fontSize: 20,
      lineHeight: 24,
    },
    saveButton: {
      width: 116,
      minHeight: 48,
      alignSelf: 'flex-start',
    },
    lookupCard: {
      zIndex: 4,
      gap: spacing.md,
    },
    formCard: {
      gap: spacing.md,
    },
    metricRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    productInfoWrap: {
      gap: spacing.xs,
    },
    productName: {
      backgroundColor: theme.isDark ? '#121212' : theme.colors.background.surfaceAlt,
      color: theme.colors.text.primary,
      fontSize: 20,
      lineHeight: 26,
      paddingHorizontal: 15,
      paddingVertical: 10,
      flexWrap: 'wrap',
      borderTopLeftRadius: radii.md,
      borderTopRightRadius: radii.md,
    },
    productInfoCard: {
      gap: spacing.md,
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,
    },
    lookupModalOverlay: {
      flex: 1,
      backgroundColor: theme.colors.overlay.strong,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xl,
    },
    lookupModalCard: {
      width: '100%',
      maxWidth: 340,
      borderRadius: radii.xl,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      backgroundColor: theme.colors.background.surfaceAlt,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.xl,
      gap: spacing.md,
    },
    lookupModalEyebrow: {
      ...typography.textStyles.caption,
      color: theme.colors.brand.primaryStrong,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    lookupModalTitle: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
    },
    lookupModalMessage: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
    },
    lookupModalCode: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
    },
    lookupModalAction: {
      minHeight: 50,
    },
    noticeBox: {
      borderRadius: radii.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      zIndex: 1,
    },
    noticeInfo: {
      backgroundColor: theme.colors.badge.info.background,
      borderColor: theme.colors.badge.info.border,
      borderWidth: 1,
    },
    noticeSuccess: {
      backgroundColor: theme.colors.badge.success.background,
      borderColor: theme.colors.badge.success.border,
      borderWidth: 1,
    },
    noticeWarning: {
      backgroundColor: theme.colors.badge.warning.background,
      borderColor: theme.colors.badge.warning.border,
      borderWidth: 1,
    },
    noticeError: {
      backgroundColor: theme.colors.badge.error.background,
      borderColor: theme.colors.badge.error.border,
      borderWidth: 1,
    },
    noticeText: {
      ...typography.textStyles.body,
      color: theme.colors.text.primary,
    },
  });
