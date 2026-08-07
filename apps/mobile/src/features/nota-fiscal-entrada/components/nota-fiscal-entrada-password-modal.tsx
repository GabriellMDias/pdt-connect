import { StyleSheet, View } from "react-native";
import { Button, Input } from "@/src/components/ui";
import { OperationalModalShell } from "@/src/features/shared/operational-entry/components/operational-modal-shell";
import {
  isValidIncomingInvoicePassword,
  isValidIncomingInvoicePalletQuantityInput,
  normalizeIncomingInvoicePasswordInput,
  normalizeIncomingInvoicePalletQuantityInput,
} from "@/src/features/nota-fiscal-entrada/utils";
import { spacing } from "@/src/theme/tokens";
import { useThemedStyles, type AppTheme } from "@/src/theme/theme-provider";

type NotaFiscalEntradaPasswordModalProps = {
  visible: boolean;
  password: string;
  palletQuantity: string;
  saving: boolean;
  errorMessage?: string | null;
  onChangePassword: (value: string) => void;
  onChangePalletQuantity: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
};

export function NotaFiscalEntradaPasswordModal({
  visible,
  password,
  palletQuantity,
  saving,
  errorMessage,
  onChangePassword,
  onChangePalletQuantity,
  onClose,
  onConfirm,
}: NotaFiscalEntradaPasswordModalProps) {
  const styles = useThemedStyles(createStyles);
  const palletQuantityIsValid =
    isValidIncomingInvoicePalletQuantityInput(palletQuantity);
  const canConfirm =
    isValidIncomingInvoicePassword(password) &&
    palletQuantityIsValid &&
    !saving;

  return (
    <OperationalModalShell
      eyebrow="Nota Fiscal"
      onClose={onClose}
      title="NF ENTRADA"
      visible={visible}
    >
      <>
        <Input
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          errorText={errorMessage ?? undefined}
          inputMode="numeric"
          keyboardType="number-pad"
          label="Senha da Nota Fiscal"
          returnKeyType="next"
          value={password}
          onChangeText={(value) => {
            onChangePassword(normalizeIncomingInvoicePasswordInput(value));
          }}
        />

        <Input
          autoCapitalize="none"
          autoCorrect={false}
          errorText={
            palletQuantityIsValid
              ? undefined
              : "Informe uma quantidade inteira não negativa."
          }
          inputMode="numeric"
          keyboardType="number-pad"
          label="Quantidade de paletes"
          returnKeyType="done"
          value={palletQuantity}
          onChangeText={(value) => {
            onChangePalletQuantity(
              normalizeIncomingInvoicePalletQuantityInput(value),
            );
          }}
          onSubmitEditing={() => {
            if (canConfirm) onConfirm();
          }}
        />

        <View style={styles.actions}>
          <Button
            disabled={saving}
            label="CANCELAR"
            style={styles.actionButton}
            variant="secondary"
            onPress={onClose}
          />
          <Button
            disabled={!canConfirm}
            label="OK"
            loading={saving}
            style={styles.actionButton}
            onPress={onConfirm}
          />
        </View>
      </>
    </OperationalModalShell>
  );
}

const createStyles = (_theme: AppTheme) =>
  StyleSheet.create({
    actions: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: spacing.sm,
    },
    actionButton: {
      flex: 1,
      minHeight: 50,
    },
  });
