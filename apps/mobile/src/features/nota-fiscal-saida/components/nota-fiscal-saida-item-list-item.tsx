import { Feather } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '@/src/components/ui';
import { isKgPackagingDescription } from '@/src/features/nota-fiscal-saida/calculation';
import type { LocalNotaFiscalSaidaItem } from '@/src/features/nota-fiscal-saida/types';
import { TransmissionStatusBadge } from '@/src/features/shared/operational-entry/components/transmission-status-badge';
import { SwipeDeleteCard } from '@/src/features/shared/operational-entry/components/swipe-delete-card';
import { spacing } from '@/src/theme/tokens';
import { useAppTheme, useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';

type NotaFiscalSaidaItemListItemProps = {
  item: LocalNotaFiscalSaidaItem;
  conferenceSyncStatus: 'pending' | 'sending' | 'sent' | 'error_temporary' | 'error_permanent';
  serverAckStatus: string | null;
  onPress: (item: LocalNotaFiscalSaidaItem) => void;
  onDelete: (item: LocalNotaFiscalSaidaItem) => void;
};

const movementLabels: Record<LocalNotaFiscalSaidaItem['movementType'], string> = {
  add: 'Adicionar',
  remove: 'Remover',
};

function formatQuantity(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 3,
    maximumFractionDigits: 3,
  });
}

export const NotaFiscalSaidaItemListItem = memo(function NotaFiscalSaidaItemListItem({
  item,
  conferenceSyncStatus,
  serverAckStatus,
  onPress,
  onDelete,
}: NotaFiscalSaidaItemListItemProps) {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const isKgPackaging = isKgPackagingDescription(item.packagingDescription);

  return (
    <SwipeDeleteCard
      deleteHelper="Deslize para a direita para excluir somente este item."
      deleteTitle="Excluir item"
      onDelete={() => {
        onDelete(item);
      }}
    >
      <Pressable
        accessibilityHint="Abre este item para consulta ou edição."
        accessibilityRole="button"
        onPress={() => {
          onPress(item);
        }}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Card padded={false} style={styles.card}>
          <View style={styles.contentWrap}>
            <View style={styles.dataSection}>
              <View style={styles.titleRow}>
                <Text numberOfLines={2} style={styles.productTitle}>
                  {item.productDescription}
                </Text>
                <Feather color={theme.colors.text.muted} name="chevron-right" size={18} />
              </View>

              <Text style={styles.infoText}>
                Código interno: <Text style={styles.infoValue}>{item.productId}</Text>
              </Text>
              <Text style={styles.infoText}>
                Código de barras:{' '}
                <Text style={styles.infoValue}>{item.barcode?.trim() ? item.barcode : '-'}</Text>
              </Text>
              <Text style={styles.infoText}>
                Movimento: <Text style={styles.infoValue}>{movementLabels[item.movementType]}</Text>
              </Text>
              <Text style={styles.infoText}>
                Quantidade:{' '}
                <Text style={styles.infoValue}>{formatQuantity(item.quantityInput)}</Text>
              </Text>
              <Text style={styles.infoText}>
                Embalagem: <Text style={styles.infoValue}>{formatQuantity(item.packageCount)}</Text>
              </Text>
              {isKgPackaging ? (
                <Text style={styles.infoText}>
                  Caixas: <Text style={styles.infoValue}>{item.boxQuantity}</Text>
                  {' - '}Peso da caixa:{' '}
                  <Text style={styles.infoValue}>{formatQuantity(item.boxWeight)}</Text>
                </Text>
              ) : null}
              <Text style={styles.infoText}>
                Total: <Text style={styles.infoValue}>{formatQuantity(item.totalQuantity)}</Text>
              </Text>
            </View>

            <TransmissionStatusBadge
              entry={{
                syncStatus: conferenceSyncStatus,
                serverAckStatus,
              }}
            />
          </View>
        </Card>
      </Pressable>
    </SwipeDeleteCard>
  );
});

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    pressed: {
      opacity: 0.94,
    },
    card: {
      overflow: 'hidden',
    },
    contentWrap: {
      minHeight: 170,
      flexDirection: 'row',
    },
    dataSection: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.md,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginBottom: spacing.xs,
    },
    productTitle: {
      flex: 1,
      color: theme.colors.text.primary,
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '700',
    },
    infoText: {
      color: theme.colors.text.muted,
      fontSize: 10,
      lineHeight: 14,
      marginBottom: 3,
    },
    infoValue: {
      color: theme.colors.text.primary,
    },
  });
