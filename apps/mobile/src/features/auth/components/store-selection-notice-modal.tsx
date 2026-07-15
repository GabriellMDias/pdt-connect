import { Modal, StyleSheet, Text, View } from 'react-native';
import { Button, Card } from '@/src/components/ui';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import { spacing, typography } from '@/src/theme/tokens';
import { useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';

export function StoreSelectionNoticeModal() {
  const styles = useThemedStyles(createStyles);
  const message = useAuthStore((state) => state.storeSelectionNotice);
  const clearNotice = useAuthStore((state) => state.clearStoreSelectionNotice);

  return (
    <Modal
      accessibilityViewIsModal
      animationType="fade"
      onRequestClose={clearNotice}
      transparent
      visible={message != null}
    >
      <View style={styles.backdrop}>
        <Card style={styles.card}>
          <Text style={styles.title}>Loja atualizada</Text>
          <Text style={styles.message}>{message}</Text>
          <Button block label="Entendi" onPress={clearNotice} />
        </Card>
      </View>
    </Modal>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.lg,
      backgroundColor: theme.colors.overlay.strong,
    },
    card: {
      width: '100%',
      maxWidth: 480,
      alignSelf: 'center',
      gap: spacing.md,
    },
    title: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
    },
    message: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
    },
  });
