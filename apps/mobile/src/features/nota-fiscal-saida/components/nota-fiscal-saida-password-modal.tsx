import { StyleSheet, View } from 'react-native';
import { Button, Input } from '@/src/components/ui';
import { OperationalModalShell } from '@/src/features/shared/operational-entry/components/operational-modal-shell';
import {
  isValidInvoicePassword,
  normalizeInvoicePasswordInput,
} from '@/src/features/nota-fiscal-saida/utils';
import { spacing } from '@/src/theme/tokens';
import { useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';

type NotaFiscalSaidaPasswordModalProps = {
  visible: boolean;
  password: string;
  saving: boolean;
  errorMessage?: string | null;
  onChangePassword: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
};

export function NotaFiscalSaidaPasswordModal({
  visible,
  password,
  saving,
  errorMessage,
  onChangePassword,
  onClose,
  onConfirm,
}: NotaFiscalSaidaPasswordModalProps) {
  const styles = useThemedStyles(createStyles);
  const canConfirm = isValidInvoicePassword(password) && !saving;

  return (
    <OperationalModalShell
      eyebrow="Nota Fiscal"
      onClose={onClose}
      title="NF SAÍDA"
      visible={visible}
    >
      <>
        <Input
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          errorText={errorMessage ?? undefined}
          helperText="Digite a senha da Nota Fiscal"
          inputMode="numeric"
          keyboardType="number-pad"
          label="Senha"
          returnKeyType="done"
          value={password}
          onChangeText={(value) => {
            onChangePassword(normalizeInvoicePasswordInput(value));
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
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    actionButton: {
      flex: 1,
      minHeight: 50,
    },
  });
