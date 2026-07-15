import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Select, type SelectOption } from '@/src/components/ui';
import type { LocalMasterStore } from '@/src/features/bootstrap/types';
import { spacing, typography } from '@/src/theme/tokens';
import { useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';

export function getSelectableSyncStores<
  T extends Pick<LocalMasterStore, 'id' | 'description' | 'storeName' | 'activeStatus'>,
>(stores: readonly T[]): T[] {
  return stores.filter((store) => store.id > 0 && store.activeStatus !== false);
}

type StoreSelectorModalProps = {
  visible: boolean;
  title: string;
  description?: string | null;
  errorMessage?: string | null;
  stores: readonly Pick<LocalMasterStore, 'id' | 'description' | 'storeName' | 'activeStatus'>[];
  selectedStoreId: number | null;
  confirmLabel?: string;
  onSelectStore: (storeId: number) => void;
  onClose: () => void;
  onConfirm: () => void;
};

export function StoreSelectorModal({
  visible,
  title,
  description,
  errorMessage,
  stores,
  selectedStoreId,
  confirmLabel = 'Sincronizar',
  onSelectStore,
  onClose,
  onConfirm,
}: StoreSelectorModalProps) {
  const styles = useThemedStyles(createStyles);
  const selectableStores = getSelectableSyncStores(stores);
  const storeOptions: SelectOption<number>[] = selectableStores.map((store) => ({
    value: store.id,
    label: `${store.id} - ${store.description}`,
    description: store.storeName || store.description,
  }));

  return (
    <Modal
      animationType="fade"
      transparent
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable onPress={onClose} style={StyleSheet.absoluteFill} />

        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          {description ? <Text style={styles.description}>{description}</Text> : null}
          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

          <Select
            emptyMessage="Nenhuma loja válida está disponível para sincronização."
            helper="Somente lojas válidas para o contexto atual aparecem aqui."
            label="Loja"
            options={storeOptions}
            placeholder="Selecionar loja"
            value={selectedStoreId}
            onChange={onSelectStore}
          />

          <View style={styles.actions}>
            <Button
              block
              label="Cancelar"
              style={styles.secondaryAction}
              variant="ghost"
              onPress={onClose}
            />
            <Button
              block
              disabled={selectedStoreId == null || selectableStores.length === 0}
              label={confirmLabel}
              style={styles.primaryAction}
              onPress={onConfirm}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: theme.colors.overlay.strong,
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.colors.border.default,
    backgroundColor: theme.colors.background.surfaceAlt,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  title: {
    ...typography.textStyles.title,
    color: theme.colors.text.primary,
  },
  description: {
    ...typography.textStyles.body,
    color: theme.colors.text.secondary,
  },
  errorText: {
    ...typography.textStyles.caption,
    color: theme.colors.badge.error.text,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  secondaryAction: {
    flex: 1,
  },
  primaryAction: {
    flex: 1,
  },
});
