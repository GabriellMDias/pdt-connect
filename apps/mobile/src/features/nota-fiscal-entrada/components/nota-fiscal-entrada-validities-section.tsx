import { FontAwesome } from "@expo/vector-icons";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Button, Card, Input } from "@/src/components/ui";
import { isNotaFiscalEntradaCompactLayout } from "@/src/features/nota-fiscal-entrada/layout";
import type { NotaFiscalEntradaValidityDraft } from "@/src/features/nota-fiscal-entrada/validities";
import {
  calculateIncomingInvoiceValidityBalance,
  formatIncomingInvoiceExpirationDatePickerValue,
  getIncomingInvoiceExpirationDatePickerValue,
  getIncomingInvoiceRemainingValidityQuantity,
  normalizeIncomingInvoiceExpirationDateInput,
} from "@/src/features/nota-fiscal-entrada/validities";
import { QuantityInput } from "@/src/features/shared/quantity-input";
import { OperationalModalShell } from "@/src/features/shared/operational-entry/components/operational-modal-shell";
import { radii, spacing, typography } from "@/src/theme/tokens";
import {
  useAppTheme,
  useThemedStyles,
  type AppTheme,
} from "@/src/theme/theme-provider";

type NotaFiscalEntradaValiditiesSectionProps = {
  validities: NotaFiscalEntradaValidityDraft[];
  allowDecimalQuantity: boolean;
  quantityDecimalScale: number;
  quantityAutoDecimalShift: boolean;
  totalCollected: number | null;
  onChange: (validities: NotaFiscalEntradaValidityDraft[]) => void;
};

type CalendarSelection = {
  clientId: string;
  date: Date;
};

let draftSequence = 0;

function createDraft(): NotaFiscalEntradaValidityDraft {
  draftSequence += 1;
  return {
    clientId: `incoming-validity-${Date.now()}-${draftSequence}`,
    expirationDateInput: "",
    quantityInput: "",
  };
}

export function NotaFiscalEntradaValiditiesSection({
  validities,
  allowDecimalQuantity,
  quantityDecimalScale,
  quantityAutoDecimalShift,
  totalCollected,
  onChange,
}: NotaFiscalEntradaValiditiesSectionProps) {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { width: windowWidth } = useWindowDimensions();
  const compactLayout = isNotaFiscalEntradaCompactLayout(windowWidth);
  const [calendarSelection, setCalendarSelection] =
    useState<CalendarSelection | null>(null);
  const quantityConfiguration = {
    allowDecimal: allowDecimalQuantity,
    decimalScale: quantityDecimalScale,
  };
  const validityBalance = calculateIncomingInvoiceValidityBalance(
    validities,
    totalCollected,
    quantityConfiguration,
  );

  function updateValidity(
    clientId: string,
    changes: Partial<NotaFiscalEntradaValidityDraft>,
  ) {
    onChange(
      validities.map((validity) =>
        validity.clientId === clientId ? { ...validity, ...changes } : validity,
      ),
    );
  }

  function applyCalendarDate(clientId: string, date: Date) {
    const expirationDateInput =
      formatIncomingInvoiceExpirationDatePickerValue(date);
    if (!expirationDateInput) return;
    updateValidity(clientId, { expirationDateInput });
  }

  function openCalendar(validity: NotaFiscalEntradaValidityDraft) {
    const value = getIncomingInvoiceExpirationDatePickerValue(
      validity.expirationDateInput,
    );

    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        mode: "date",
        title: "Data de validade",
        value,
        onChange: (event, selectedDate) => {
          if (event.type === "set" && selectedDate) {
            applyCalendarDate(validity.clientId, selectedDate);
          }
        },
      });
      return;
    }

    setCalendarSelection({ clientId: validity.clientId, date: value });
  }

  return (
    <>
      <Card style={styles.card}>
        <View style={styles.header}>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>Validades</Text>
          </View>
          <Button
            accessibilityLabel="Adicionar validade"
            leftSlot={
              <FontAwesome
                color={theme.colors.brand.primaryStrong}
                name="plus"
                size={16}
              />
            }
            size="sm"
            style={styles.addButton}
            variant="ghost"
            onPress={() => onChange([...validities, createDraft()])}
          />
        </View>

        {validities.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Nenhuma validade informada.</Text>
          </View>
        ) : (
          <View style={styles.rows}>
            {validities.map((validity, index) => (
              <View key={validity.clientId} style={styles.row}>
                <View
                  style={[
                    styles.dateField,
                    compactLayout && styles.compactDateField,
                  ]}
                >
                  <Input
                    accessibilityLabel={`Data de validade ${index + 1}`}
                    keyboardType="number-pad"
                    label="Data de validade"
                    leftSlot={
                      <Pressable
                        accessibilityHint="Abre o seletor de data sem bloquear a digitação manual."
                        accessibilityLabel={`Abrir calendário da validade ${index + 1}`}
                        accessibilityRole="button"
                        hitSlop={8}
                        style={styles.calendarTrigger}
                        onPress={() => openCalendar(validity)}
                      >
                        <FontAwesome
                          color={theme.colors.text.secondary}
                          name="calendar"
                          size={16}
                        />
                      </Pressable>
                    }
                    maxLength={10}
                    placeholder="DD/MM/AAAA"
                    returnKeyType="next"
                    value={validity.expirationDateInput}
                    onChangeText={(value) =>
                      updateValidity(validity.clientId, {
                        expirationDateInput:
                          normalizeIncomingInvoiceExpirationDateInput(value),
                      })
                    }
                  />
                </View>
                <View
                  style={[
                    styles.quantityField,
                    compactLayout && styles.compactQuantityField,
                  ]}
                >
                  <QuantityInput
                    allowDecimal={allowDecimalQuantity}
                    autoDecimalShift={quantityAutoDecimalShift}
                    decimalScale={quantityDecimalScale}
                    label="Quantidade"
                    value={validity.quantityInput}
                    onValueChange={(value) =>
                      updateValidity(validity.clientId, {
                        quantityInput: value,
                      })
                    }
                    onFocus={() => {
                      if (
                        !validity.expirationDateInput.trim() ||
                        validity.quantityInput.trim()
                      ) {
                        return;
                      }
                      const remainingQuantity =
                        getIncomingInvoiceRemainingValidityQuantity(
                          validities,
                          validity.clientId,
                          totalCollected,
                          quantityConfiguration,
                        );
                      if (!remainingQuantity) return;
                      updateValidity(validity.clientId, {
                        quantityInput: remainingQuantity,
                      });
                    }}
                  />
                </View>
                <Button
                  accessibilityLabel={`Remover validade ${index + 1}`}
                  accessibilityHint="Remove esta linha de validade."
                  leftSlot={
                    <FontAwesome
                      color={theme.colors.status.error}
                      name="trash"
                      size={18}
                    />
                  }
                  size="md"
                  style={styles.removeButton}
                  variant="ghost"
                  onPress={() =>
                    onChange(
                      validities.filter(
                        (candidate) => candidate.clientId !== validity.clientId,
                      ),
                    )
                  }
                />
              </View>
            ))}
          </View>
        )}

        {validityBalance.message ? (
          <Text
            style={[
              styles.balanceMessage,
              validityBalance.status === "complete"
                ? styles.balanceComplete
                : validityBalance.status === "exceeded"
                  ? styles.balanceExceeded
                  : styles.balanceRemaining,
            ]}
          >
            {validityBalance.message}
          </Text>
        ) : null}
      </Card>

      {calendarSelection && Platform.OS !== "android" ? (
        <OperationalModalShell
          eyebrow="Nota Fiscal"
          title="Data de validade"
          visible
          onClose={() => setCalendarSelection(null)}
        >
          <>
            <DateTimePicker
              display="spinner"
              locale="pt-BR"
              mode="date"
              themeVariant={theme.isDark ? "dark" : "light"}
              value={calendarSelection.date}
              onChange={(_event, selectedDate) => {
                if (!selectedDate) return;
                setCalendarSelection((current) =>
                  current ? { ...current, date: selectedDate } : current,
                );
              }}
            />
            <View style={styles.calendarActions}>
              <Button
                label="CANCELAR"
                style={styles.calendarActionButton}
                variant="secondary"
                onPress={() => setCalendarSelection(null)}
              />
              <Button
                label="OK"
                style={styles.calendarActionButton}
                onPress={() => {
                  applyCalendarDate(
                    calendarSelection.clientId,
                    calendarSelection.date,
                  );
                  setCalendarSelection(null);
                }}
              />
            </View>
          </>
        </OperationalModalShell>
      ) : null}
    </>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    card: { gap: spacing.md },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: spacing.sm,
    },
    titleBlock: { flex: 1, gap: spacing.xxs },
    title: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
    },
    helper: {
      ...typography.textStyles.caption,
      color: theme.colors.text.secondary,
    },
    addButton: {
      width: 40,
      minHeight: 40,
      flexShrink: 0,
      paddingHorizontal: 0,
      borderColor: theme.colors.border.subtle,
      backgroundColor: theme.colors.background.surfaceMuted,
    },
    emptyState: {
      borderRadius: radii.md,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: theme.colors.border.default,
      backgroundColor: theme.colors.background.surfaceMuted,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.lg,
      alignItems: "center",
    },
    emptyText: {
      ...typography.textStyles.body,
      color: theme.colors.text.muted,
      textAlign: "center",
    },
    rows: { gap: spacing.md },
    row: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: spacing.sm,
    },
    dateField: { flex: 1.3, minWidth: 0 },
    compactDateField: { flex: 1.2 },
    calendarTrigger: {
      width: 24,
      minHeight: 32,
      alignItems: "center",
      justifyContent: "center",
    },
    quantityField: { flex: 0.9, minWidth: 0 },
    compactQuantityField: { flex: 0.8 },
    removeButton: {
      width: 48,
      minHeight: 56,
      paddingHorizontal: 0,
      borderColor: theme.colors.badge.error.border,
    },
    calendarActions: {
      flexDirection: "row",
      gap: spacing.sm,
    },
    calendarActionButton: { flex: 1 },
    balanceMessage: {
      ...typography.textStyles.caption,
    },
    balanceComplete: { color: theme.colors.badge.success.text },
    balanceRemaining: { color: theme.colors.badge.warning.text },
    balanceExceeded: { color: theme.colors.badge.error.text },
  });
