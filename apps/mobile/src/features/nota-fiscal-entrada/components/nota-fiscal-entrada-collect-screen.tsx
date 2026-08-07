import { FontAwesome } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button, Card } from "@/src/components/ui";
import { useAuthStore } from "@/src/features/auth/store/use-auth-store";
import {
  calculateNotaFiscalEntradaTotal,
  isIncomingInvoiceKgPackaging,
  isNonNegativeIncomingInvoiceDecimalInput,
  isNonNegativeIncomingInvoiceIntegerInput,
} from "@/src/features/nota-fiscal-entrada/calculation";
import {
  createLocalNotaFiscalEntradaItem,
  getLocalNotaFiscalEntradaConference,
  getLocalNotaFiscalEntradaItem,
  updateLocalNotaFiscalEntradaItem,
} from "@/src/features/nota-fiscal-entrada/data/nota-fiscal-entrada-db";
import { NotaFiscalEntradaValiditiesSection } from "@/src/features/nota-fiscal-entrada/components/nota-fiscal-entrada-validities-section";
import type {
  LocalNotaFiscalEntradaConference,
  LocalNotaFiscalEntradaItem,
  NotaFiscalEntradaItemValidityInput,
} from "@/src/features/nota-fiscal-entrada/types";
import {
  formatIncomingInvoiceTemperatureInput,
  incomingInvoiceTemperatureNumberToCanonical,
  isValidIncomingInvoiceTemperatureInput,
  normalizeIncomingInvoiceTemperatureInput,
  parseIncomingInvoiceTemperature,
  validateIncomingInvoiceTemperatureLimit,
} from "@/src/features/nota-fiscal-entrada/temperature";
import {
  buildNotaFiscalEntradaScanContextKey,
  parseSingleIncomingInvoiceParam,
} from "@/src/features/nota-fiscal-entrada/utils";
import {
  formatIncomingInvoiceExpirationDate,
  parseIncomingInvoiceValidityDrafts,
  type NotaFiscalEntradaValidityDraft,
} from "@/src/features/nota-fiscal-entrada/validities";
import { FeatureScreenLayout } from "@/src/features/shared/components/feature-screen-layout";
import { ProductLookupField } from "@/src/features/shared/products/components/product-lookup-field";
import {
  getLocalCatalogProductById,
  searchLocalCatalogProducts,
} from "@/src/features/shared/products/data/product-catalog-db";
import { useProductScanStore } from "@/src/features/shared/products/store/use-product-scan-store";
import type { LocalCatalogProduct } from "@/src/features/shared/products/types";
import {
  DEFAULT_QUANTITY_SCALE,
  QuantityInput,
  quantityNumberToCanonical,
} from "@/src/features/shared/quantity-input";
import {
  playOperationalErrorAsync,
  playOperationalSuccessAsync,
  warmupOperationalFeedbackAsync,
} from "@/src/features/shared/services/operational-feedback.service";
import { MovementMetricField } from "@/src/features/shared/stock-movement/components/movement-metric-field";
import { MovementTypeToggle } from "@/src/features/shared/stock-movement/components/movement-type-toggle";
import { useQuantityDecimalRevalidation } from "@/src/features/shared/stock-movement/hooks/use-quantity-decimal-revalidation";
import {
  formatCurrency,
  parseInputNumber,
} from "@/src/features/shared/stock-movement/utils";
import { radii, spacing, typography } from "@/src/theme/tokens";
import {
  useAppTheme,
  useThemedStyles,
  type AppTheme,
} from "@/src/theme/theme-provider";

function resolveExactMatch(
  query: string,
  products: LocalCatalogProduct[],
): LocalCatalogProduct | null {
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

function formatQuantity(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "-";
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 3,
    maximumFractionDigits: 3,
  });
}

function buildEditableProductFromItem(
  item: LocalNotaFiscalEntradaItem,
): LocalCatalogProduct {
  const decimalAllowed =
    !Number.isInteger(item.quantityInput) ||
    item.validities.some((validity) => !Number.isInteger(validity.quantity)) ||
    isIncomingInvoiceKgPackaging(item.packagingDescription);
  return {
    id: item.productId,
    storeId: item.storeId,
    barcode: item.barcode,
    description: item.productDescription,
    packageQuantity: null,
    packagingTypeId: null,
    packagingDescription: item.packagingDescription,
    shelfCode: null,
    activeStatus: true,
    decimalAllowed,
    quantityScale: decimalAllowed ? DEFAULT_QUANTITY_SCALE : 0,
    salePrice: item.salePrice,
    stockQuantity: item.stockQuantity,
    exchangeQuantity: null,
    averageCostWithTax: item.averageCostWithTax,
    grossWeight: null,
    syncedAt: item.updatedAt,
    updatedAt: item.updatedAt,
  };
}

export function NotaFiscalEntradaCollectScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    conferenceId?: string | string[];
    itemId?: string | string[];
  }>();
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const currentUser = useAuthStore((state) => state.currentUser);
  const storeId = useAuthStore((state) => state.currentStoreId);
  const quantityAutoDecimalShift = useAuthStore(
    (state) => state.quantityAutoDecimalShift,
  );
  const consumeSelection = useProductScanStore(
    (state) => state.consumeSelection,
  );
  const consumeLookupFailure = useProductScanStore(
    (state) => state.consumeLookupFailure,
  );
  const conferenceId = parseSingleIncomingInvoiceParam(
    params.conferenceId,
  ).trim();
  const itemId = parseSingleIncomingInvoiceParam(params.itemId).trim();
  const scanContextKey =
    storeId && conferenceId
      ? buildNotaFiscalEntradaScanContextKey(storeId, conferenceId)
      : "";

  const productInputRef = useRef<TextInput>(null);
  const quantityInputRef = useRef<TextInput>(null);
  const packageCountInputRef = useRef<TextInput>(null);
  const boxQuantityInputRef = useRef<TextInput>(null);
  const boxWeightInputRef = useRef<TextInput>(null);
  const temperatureInputRef = useRef<TextInput>(null);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [conference, setConference] =
    useState<LocalNotaFiscalEntradaConference | null>(null);
  const [editingItem, setEditingItem] =
    useState<LocalNotaFiscalEntradaItem | null>(null);
  const [isLoadingConference, setIsLoadingConference] = useState(true);
  const [conferenceLoadError, setConferenceLoadError] = useState<string | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selectedProduct, setSelectedProduct] =
    useState<LocalCatalogProduct | null>(null);
  const [suggestions, setSuggestions] = useState<LocalCatalogProduct[]>([]);
  const [suggestionsVisible, setSuggestionsVisible] = useState(false);
  const [hasInteractedWithLookup, setHasInteractedWithLookup] = useState(false);
  const [movementType, setMovementType] =
    useState<LocalNotaFiscalEntradaItem["movementType"]>("add");
  const [quantityInput, setQuantityInput] = useState("");
  const [packageCountInput, setPackageCountInput] = useState("1");
  const [boxQuantityInput, setBoxQuantityInput] = useState("");
  const [boxWeightInput, setBoxWeightInput] = useState("");
  const [temperatureInput, setTemperatureInput] = useState("");
  const [validityDrafts, setValidityDrafts] = useState<
    NotaFiscalEntradaValidityDraft[]
  >([]);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<
    "success" | "warning" | "error" | "info"
  >("info");
  const [scannerLookupModalCode, setScannerLookupModalCode] = useState<
    string | null
  >(null);
  const [blockingNotice, setBlockingNotice] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const selectedProductIsKg = isIncomingInvoiceKgPackaging(
    selectedProduct?.packagingDescription,
  );
  const totalCalculation = useMemo(
    () =>
      calculateNotaFiscalEntradaTotal({
        quantityInput,
        packageCountInput,
        boxQuantityInput,
        boxWeightInput,
        isKgPackaging: selectedProductIsKg,
      }),
    [
      boxQuantityInput,
      boxWeightInput,
      packageCountInput,
      quantityInput,
      selectedProductIsKg,
    ],
  );
  const hasTotalInputs =
    quantityInput.trim() !== "" && packageCountInput.trim() !== "";

  useQuantityDecimalRevalidation({
    enabled: selectedProduct != null,
    allowDecimal: selectedProduct?.decimalAllowed ?? false,
    quantityInput,
    setQuantityInput,
    onInvalid: useCallback((message: string) => {
      setNoticeMessage(null);
      setBlockingNotice({ title: "Atenção", message });
    }, []),
  });

  const dismissSuggestions = useCallback(() => {
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = null;
    }
    setSuggestionsVisible(false);
    Keyboard.dismiss();
    productInputRef.current?.blur();
  }, []);

  const changeSelectedProduct = useCallback(
    (product: LocalCatalogProduct | null) => {
      setSelectedProduct(product);
      setBoxQuantityInput("");
      setBoxWeightInput("");
    },
    [],
  );

  const dismissBlockingNotice = useCallback(() => {
    setBlockingNotice(null);
    if (selectedProduct) {
      quantityInputRef.current?.focus();
    } else {
      productInputRef.current?.focus();
    }
  }, [selectedProduct]);

  const openScanner = useCallback(() => {
    if (!storeId || !conferenceId) {
      setNoticeTone("warning");
      setNoticeMessage(
        "Não foi possível identificar esta conferência para abrir o leitor.",
      );
      void playOperationalErrorAsync();
      return;
    }
    dismissSuggestions();
    router.push({
      pathname: "/entrada-scan" as Href,
      params: { conferenceId, storeId: String(storeId) },
    } as Href);
  }, [conferenceId, dismissSuggestions, router, storeId]);

  useEffect(() => {
    void warmupOperationalFeedbackAsync();
    return () => {
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCollection() {
      if (!conferenceId || !currentUser || !storeId) {
        if (!cancelled) setIsLoadingConference(false);
        return;
      }
      setIsLoadingConference(true);
      setConferenceLoadError(null);
      try {
        const [nextConference, nextItem] = await Promise.all([
          getLocalNotaFiscalEntradaConference({
            id: conferenceId,
            userId: currentUser.id,
            storeId,
          }),
          itemId
            ? getLocalNotaFiscalEntradaItem({
                id: itemId,
                conferenceId,
                userId: currentUser.id,
                storeId,
              })
            : Promise.resolve(null),
        ]);
        if (!nextConference) {
          throw new Error(
            "A conferência de NF Entrada não foi encontrada nesta loja.",
          );
        }
        if (itemId && !nextItem) {
          throw new Error(
            "O item selecionado não foi encontrado nesta NF Entrada.",
          );
        }
        if (cancelled) return;
        setConference(nextConference);
        setEditingItem(nextItem);

        if (nextItem) {
          const catalogProduct = await getLocalCatalogProductById(
            storeId,
            nextItem.productId,
          );
          if (cancelled) return;
          const editableProduct = {
            ...(catalogProduct ?? buildEditableProductFromItem(nextItem)),
            barcode: nextItem.barcode,
          };
          setSelectedProduct(editableProduct);
          setHasInteractedWithLookup(true);
          setQuery(
            nextItem.barcode?.trim()
              ? nextItem.barcode
              : String(nextItem.productId),
          );
          setMovementType(nextItem.movementType);
          setQuantityInput(
            quantityNumberToCanonical(
              nextItem.quantityInput,
              editableProduct.quantityScale,
            ),
          );
          setPackageCountInput(
            quantityNumberToCanonical(nextItem.packageCount, 0),
          );
          setBoxQuantityInput(
            quantityNumberToCanonical(nextItem.boxQuantity, 0),
          );
          setBoxWeightInput(
            quantityNumberToCanonical(
              nextItem.boxWeight,
              DEFAULT_QUANTITY_SCALE,
            ),
          );
          setTemperatureInput(
            incomingInvoiceTemperatureNumberToCanonical(nextItem.temperature),
          );
          setValidityDrafts(
            nextItem.validities.map((validity) => ({
              clientId: validity.id,
              expirationDateInput: formatIncomingInvoiceExpirationDate(
                validity.expirationDate,
              ),
              quantityInput: quantityNumberToCanonical(
                validity.quantity,
                editableProduct.quantityScale,
              ),
            })),
          );
        }
      } catch (error) {
        if (!cancelled) {
          setConference(null);
          setEditingItem(null);
          setConferenceLoadError(
            error instanceof Error
              ? error.message
              : "Não foi possível carregar a conferência.",
          );
        }
      } finally {
        if (!cancelled) setIsLoadingConference(false);
      }
    }
    void loadCollection();
    return () => {
      cancelled = true;
    };
  }, [conferenceId, currentUser, itemId, storeId]);

  useEffect(() => {
    let cancelled = false;
    async function loadSuggestions() {
      if (!storeId) {
        if (!cancelled) setSuggestions([]);
        return;
      }
      const nextSuggestions = await searchLocalCatalogProducts({
        storeId,
        query: deferredQuery,
        limit: deferredQuery.trim() ? 15 : 8,
      });
      if (!cancelled) setSuggestions(nextSuggestions);
    }
    void loadSuggestions();
    return () => {
      cancelled = true;
    };
  }, [deferredQuery, storeId]);

  useFocusEffect(
    useCallback(() => {
      if (!storeId || !conferenceId) return;
      const lookupFailure = consumeLookupFailure(scanContextKey);
      if (lookupFailure) {
        changeSelectedProduct(null);
        setHasInteractedWithLookup(true);
        setQuery(lookupFailure.scannedCode);
        setSuggestionsVisible(false);
        setNoticeMessage(null);
        setScannerLookupModalCode(lookupFailure.scannedCode);
        return;
      }

      const selection = consumeSelection(scanContextKey);
      if (!selection) return;
      let cancelled = false;
      void (async () => {
        const product = await getLocalCatalogProductById(
          storeId,
          selection.productId,
        );
        if (cancelled) return;
        if (!product || !product.activeStatus) {
          setNoticeTone("warning");
          setNoticeMessage(
            "Produto lido não foi encontrado na base local atual.",
          );
          await playOperationalErrorAsync();
          return;
        }
        changeSelectedProduct({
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
        setSuggestionsVisible(false);
        setNoticeMessage(null);
        if (
          selection.derivedQuantity != null &&
          selection.derivedQuantity > 0
        ) {
          setQuantityInput(
            quantityNumberToCanonical(
              selection.derivedQuantity,
              product.quantityScale,
            ),
          );
        }
        quantityInputRef.current?.focus();
      })();
      return () => {
        cancelled = true;
      };
    }, [
      changeSelectedProduct,
      conferenceId,
      consumeLookupFailure,
      consumeSelection,
      scanContextKey,
      storeId,
    ]),
  );

  async function submitProductLookup() {
    const exactMatch = resolveExactMatch(query, suggestions);
    if (exactMatch) {
      changeSelectedProduct(exactMatch);
      setQuery(
        exactMatch.barcode?.trim() ? exactMatch.barcode : String(exactMatch.id),
      );
      setSuggestionsVisible(false);
      setNoticeMessage(null);
      quantityInputRef.current?.focus();
      return;
    }
    setSuggestionsVisible(true);
    setNoticeTone("warning");
    setNoticeMessage(
      "Nenhum produto compatível foi encontrado para o valor digitado.",
    );
    await playOperationalErrorAsync();
  }

  async function saveItem() {
    if (!currentUser || !storeId || !conference || isSaving) return;
    if (!selectedProduct) {
      setNoticeMessage(null);
      setBlockingNotice({
        title: "Atenção",
        message: "Selecione um produto antes de salvar o item.",
      });
      await playOperationalErrorAsync();
      return;
    }

    const quantityValue = parseInputNumber(quantityInput);
    const packageCountValue = parseInputNumber(packageCountInput);
    const boxQuantityValue = selectedProductIsKg
      ? parseInputNumber(boxQuantityInput)
      : 0;
    const boxWeightValue = selectedProductIsKg
      ? parseInputNumber(boxWeightInput)
      : 0;
    const totalValue = totalCalculation.total;
    let temperatureValue: number | null;
    let validityValues: NotaFiscalEntradaItemValidityInput[];

    try {
      temperatureValue = parseIncomingInvoiceTemperature(temperatureInput);
      validateIncomingInvoiceTemperatureLimit(
        temperatureValue,
        selectedProduct.temperature ?? null,
      );
      validityValues = parseIncomingInvoiceValidityDrafts(
        validityDrafts,
        {
          allowDecimal: selectedProduct.decimalAllowed,
          decimalScale: selectedProduct.quantityScale,
        },
        totalValue,
      );
    } catch (error) {
      setNoticeMessage(null);
      setBlockingNotice({
        title: "Atenção",
        message:
          error instanceof Error
            ? error.message
            : "Revise a temperatura e as validades informadas.",
      });
      await playOperationalErrorAsync();
      return;
    }

    if (quantityValue <= 0 || packageCountValue <= 0) {
      setNoticeMessage(null);
      setBlockingNotice({
        title: "Atenção",
        message:
          "Informe quantidade e embalagem válidas antes de salvar o item.",
      });
      await playOperationalErrorAsync();
      return;
    }
    if (
      selectedProductIsKg &&
      (!isNonNegativeIncomingInvoiceIntegerInput(boxQuantityInput) ||
        !isNonNegativeIncomingInvoiceDecimalInput(boxWeightInput))
    ) {
      setNoticeMessage(null);
      setBlockingNotice({
        title: "Atenção",
        message:
          "Informe Quantidade Caixa inteira e Peso Caixa decimal sem valores negativos.",
      });
      await playOperationalErrorAsync();
      return;
    }
    if (totalValue == null) {
      setNoticeMessage(null);
      setBlockingNotice({
        title: "Atenção",
        message:
          "O Total não pode ser negativo. Revise Quantidade Caixa e Peso Caixa.",
      });
      await playOperationalErrorAsync();
      return;
    }

    try {
      setIsSaving(true);
      setNoticeMessage(null);
      const itemInput = {
        conferenceId: conference.id,
        userId: currentUser.id,
        storeId,
        product: selectedProduct,
        movementType,
        quantityInput: quantityValue,
        packageCount: packageCountValue,
        totalQuantity: totalValue,
        boxQuantity: boxQuantityValue,
        boxWeight: boxWeightValue,
        temperature: temperatureValue,
        validities: validityValues,
      };
      if (editingItem) {
        await updateLocalNotaFiscalEntradaItem({
          ...itemInput,
          id: editingItem.id,
        });
        await playOperationalSuccessAsync();
        router.back();
        return;
      }
      await createLocalNotaFiscalEntradaItem(itemInput);
      await playOperationalSuccessAsync();
      setNoticeTone("success");
      setQuery("");
      setSelectedProduct(null);
      setQuantityInput("");
      setPackageCountInput("1");
      setBoxQuantityInput("");
      setBoxWeightInput("");
      setTemperatureInput("");
      setValidityDrafts([]);
      setSuggestionsVisible(false);
      setHasInteractedWithLookup(true);
      productInputRef.current?.focus();
    } catch (error) {
      setNoticeMessage(null);
      setBlockingNotice({
        title: "Erro",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível salvar o item da Nota Fiscal.",
      });
      await playOperationalErrorAsync();
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoadingConference) {
    return (
      <FeatureScreenLayout onBackPress={() => router.back()} title="NF ENTRADA">
        <View style={styles.loadingState}>
          <ActivityIndicator
            color={theme.colors.brand.primaryStrong}
            size="large"
          />
        </View>
      </FeatureScreenLayout>
    );
  }

  if (!currentUser || !storeId || !conferenceId || !conference) {
    return (
      <FeatureScreenLayout onBackPress={() => router.back()} title="NF ENTRADA">
        <View style={styles.loadingState}>
          <Text style={styles.modalTitle}>Conferência não encontrada</Text>
          <Text style={styles.modalText}>
            {conferenceLoadError ??
              "Volte e abra novamente uma conferência válida."}
          </Text>
        </View>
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
      title="NF ENTRADA"
    >
      {suggestionsVisible ? (
        <Pressable
          onPress={dismissSuggestions}
          style={styles.suggestionsBackdrop}
        />
      ) : null}

      <Card style={styles.topCard} variant="muted">
        <View style={styles.topCardHeader}>
          <View style={styles.invoiceBlock}>
            <Text style={styles.topEyebrow}>Senha da NF</Text>
            <Text style={styles.topValue}>{conference.invoicePassword}</Text>
            <Text style={styles.topHelper}>
              Paletes: {conference.palletQuantity ?? "Não informado"}
            </Text>
          </View>
          <Button
            disabled={totalCalculation.hasNegativeResult}
            label="Salvar"
            leftSlot={<FontAwesome color="white" name="save" size={18} />}
            loading={isSaving}
            style={styles.saveButton}
            onPress={() => void saveItem()}
          />
        </View>
      </Card>

      <Card style={styles.lookupCard}>
        <ProductLookupField
          ref={productInputRef}
          helper="Descrição, EAN ou código interno"
          label="Produto"
          placeholder="Código, EAN ou descrição"
          selectedProductId={selectedProduct?.id ?? null}
          suggestions={suggestions}
          suggestionsVisible={suggestionsVisible}
          value={query}
          onBlur={() => {
            blurTimeoutRef.current = setTimeout(() => {
              setSuggestionsVisible(false);
            }, 120);
          }}
          onCameraPress={openScanner}
          onChangeText={(value) => {
            setHasInteractedWithLookup(true);
            changeSelectedProduct(null);
            setQuery(value);
            setSuggestionsVisible(true);
            setNoticeMessage(null);
          }}
          onClear={() => {
            changeSelectedProduct(null);
            setQuery("");
            setSuggestionsVisible(false);
            setNoticeMessage(null);
          }}
          onFocus={() => {
            setHasInteractedWithLookup(true);
            setSuggestionsVisible(true);
          }}
          onPressIn={() => {
            setHasInteractedWithLookup(true);
          }}
          onSelectProduct={(product) => {
            if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
            changeSelectedProduct(product);
            setHasInteractedWithLookup(true);
            setQuery(
              product.barcode?.trim() ? product.barcode : String(product.id),
            );
            setSuggestionsVisible(false);
            setNoticeMessage(null);
            quantityInputRef.current?.focus();
          }}
          onSubmitEditing={() => void submitProductLookup()}
        />

        {hasInteractedWithLookup && selectedProduct ? (
          <View style={styles.selectedProductBox}>
            <Text style={styles.selectedProductName}>
              {selectedProduct.description}
            </Text>
            <Text style={styles.selectedProductMeta}>
              Código interno:{" "}
              <Text style={styles.selectedProductValue}>
                {selectedProduct.id}
              </Text>
            </Text>
            <Text style={styles.selectedProductMeta}>
              EAN:{" "}
              <Text style={styles.selectedProductValue}>
                {selectedProduct.barcode?.trim()
                  ? selectedProduct.barcode
                  : "-"}
              </Text>
            </Text>
            <Text style={styles.selectedProductMeta}>
              Embalagem:{" "}
              <Text style={styles.selectedProductValue}>
                {selectedProduct.packagingDescription ?? "-"}
                {selectedProduct.packageQuantity != null
                  ? ` / ${formatQuantity(selectedProduct.packageQuantity)}`
                  : ""}
              </Text>
            </Text>
          </View>
        ) : null}
      </Card>

      <Card style={styles.formCard}>
        <MovementTypeToggle
          addLabel="Adicionar"
          removeLabel="Remover"
          value={movementType}
          onChange={setMovementType}
        />

        <View style={styles.metricsRow}>
          <QuantityInput
            allowDecimal={selectedProduct?.decimalAllowed ?? false}
            autoDecimalShift={quantityAutoDecimalShift}
            decimalScale={selectedProduct?.quantityScale ?? 0}
            inputRef={quantityInputRef}
            label="Quantidade"
            value={quantityInput}
            onValueChange={setQuantityInput}
            onSubmitEditing={() => packageCountInputRef.current?.focus()}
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
              if (selectedProductIsKg) {
                boxQuantityInputRef.current?.focus();
              } else {
                temperatureInputRef.current?.focus();
              }
            }}
          />
          <MovementMetricField
            editable={false}
            error={
              totalCalculation.hasNegativeResult
                ? "O Total não pode ser negativo."
                : null
            }
            label="Total"
            value={
              hasTotalInputs && totalCalculation.total != null
                ? formatQuantity(totalCalculation.total)
                : ""
            }
          />
        </View>

        <View style={styles.metricsRow}>
          <QuantityInput
            allowDecimal={false}
            autoDecimalShift={quantityAutoDecimalShift}
            decimalScale={0}
            disabled={!selectedProductIsKg}
            inputRef={boxQuantityInputRef}
            label="Quantidade Caixa"
            value={selectedProductIsKg ? boxQuantityInput : ""}
            onValueChange={setBoxQuantityInput}
            onSubmitEditing={() => boxWeightInputRef.current?.focus()}
          />
          <QuantityInput
            allowDecimal
            autoDecimalShift={quantityAutoDecimalShift}
            decimalScale={DEFAULT_QUANTITY_SCALE}
            disabled={!selectedProductIsKg}
            inputRef={boxWeightInputRef}
            label="Peso Caixa"
            value={selectedProductIsKg ? boxWeightInput : ""}
            onValueChange={setBoxWeightInput}
            onSubmitEditing={() => temperatureInputRef.current?.focus()}
          />
          <MovementMetricField
            accessibilityHint="Informe uma temperatura positiva ou negativa usando vírgula ou ponto."
            error={
              isValidIncomingInvoiceTemperatureInput(temperatureInput)
                ? null
                : "Informe uma temperatura decimal válida."
            }
            inputRef={temperatureInputRef}
            keyboardType="numbers-and-punctuation"
            label="Temperatura (°C)"
            value={formatIncomingInvoiceTemperatureInput(temperatureInput)}
            onChangeText={(value) => {
              setTemperatureInput(
                normalizeIncomingInvoiceTemperatureInput(value),
              );
            }}
            onSubmitEditing={() => void saveItem()}
          />
        </View>

        <View style={styles.metricsRow}>
          <MovementMetricField
            editable={false}
            label="Estoque"
            value={formatQuantity(selectedProduct?.stockQuantity)}
          />
          <MovementMetricField
            editable={false}
            label="Preço Venda"
            value={formatCurrency(selectedProduct?.salePrice) || "-"}
          />
          <MovementMetricField
            editable={false}
            label="Preço Custo"
            value={formatCurrency(selectedProduct?.averageCostWithTax) || "-"}
          />
        </View>

        {noticeMessage ? (
          <View
            style={[
              styles.noticeBox,
              noticeTone === "success"
                ? styles.noticeSuccess
                : noticeTone === "warning"
                  ? styles.noticeWarning
                  : noticeTone === "error"
                    ? styles.noticeError
                    : styles.noticeInfo,
            ]}
          >
            <Text style={styles.noticeText}>{noticeMessage}</Text>
          </View>
        ) : null}
      </Card>

      <NotaFiscalEntradaValiditiesSection
        allowDecimalQuantity={selectedProduct?.decimalAllowed ?? false}
        quantityAutoDecimalShift={quantityAutoDecimalShift}
        quantityDecimalScale={selectedProduct?.quantityScale ?? 0}
        totalCollected={totalCalculation.total}
        validities={validityDrafts}
        onChange={setValidityDrafts}
      />

      <Modal
        animationType="fade"
        transparent
        visible={scannerLookupModalCode != null}
      >
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>Produto não encontrado</Text>
            <Text style={styles.modalText}>
              Produto não encontrado para o código informado.
            </Text>
            {scannerLookupModalCode ? (
              <Text style={styles.modalCode}>
                Código lido: {scannerLookupModalCode}
              </Text>
            ) : null}
            <Button
              label="OK"
              onPress={() => {
                setScannerLookupModalCode(null);
                productInputRef.current?.focus();
              }}
            />
          </Card>
        </View>
      </Modal>

      <Modal animationType="fade" transparent visible={blockingNotice != null}>
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {blockingNotice?.title ?? "Erro"}
            </Text>
            <Text style={styles.modalText}>
              {blockingNotice?.message ?? ""}
            </Text>
            <Button label="OK" onPress={dismissBlockingNotice} />
          </Card>
        </View>
      </Modal>
    </FeatureScreenLayout>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    body: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.lg,
      paddingBottom: 48,
      gap: spacing.md,
    },
    loadingState: {
      flex: 1,
      minHeight: 260,
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.xs,
    },
    suggestionsBackdrop: { ...StyleSheet.absoluteFillObject, zIndex: 10 },
    topCard: { zIndex: 1 },
    topCardHeader: {
      flexDirection: "row",
      gap: spacing.sm,
      alignItems: "flex-start",
      justifyContent: "space-between",
    },
    invoiceBlock: { flex: 1, gap: spacing.xxs },
    saveButton: { width: 116, minHeight: 48, alignSelf: "flex-start" },
    topEyebrow: {
      ...typography.textStyles.caption,
      color: theme.colors.brand.primaryStrong,
      textTransform: "uppercase",
    },
    topValue: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
    },
    topHelper: {
      ...typography.textStyles.caption,
      color: theme.colors.text.secondary,
    },
    lookupCard: { zIndex: 11, gap: spacing.md },
    selectedProductBox: {
      marginTop: spacing.md,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      backgroundColor: theme.colors.background.surfaceMuted,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      gap: spacing.xxs,
    },
    selectedProductName: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
    },
    selectedProductMeta: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
    },
    selectedProductValue: { color: theme.colors.text.secondary },
    formCard: { gap: spacing.md },
    metricsRow: { flexDirection: "row", gap: spacing.sm },
    noticeBox: {
      borderRadius: radii.md,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    noticeInfo: {
      backgroundColor: theme.colors.badge.info.background,
      borderColor: theme.colors.badge.info.border,
    },
    noticeSuccess: {
      backgroundColor: theme.colors.badge.success.background,
      borderColor: theme.colors.badge.success.border,
    },
    noticeWarning: {
      backgroundColor: theme.colors.badge.warning.background,
      borderColor: theme.colors.badge.warning.border,
    },
    noticeError: {
      backgroundColor: theme.colors.badge.error.background,
      borderColor: theme.colors.badge.error.border,
    },
    noticeText: {
      ...typography.textStyles.body,
      color: theme.colors.text.primary,
    },
    modalOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: theme.colors.overlay.strong,
      paddingHorizontal: spacing.xl,
    },
    modalCard: { width: "100%", maxWidth: 360, gap: spacing.md },
    modalTitle: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
      textAlign: "center",
    },
    modalText: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
      textAlign: "center",
    },
    modalCode: {
      ...typography.textStyles.code,
      color: theme.colors.text.muted,
      textAlign: "center",
    },
  });
