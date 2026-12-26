import { Modal, ScrollView, StyleSheet, Text, View, type DimensionValue } from 'react-native';
import { Card, Button } from '@/src/components/ui';
import { spacing, typography } from '@/src/theme/tokens';
import { useAppTheme, useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';
import type {
  AndroidReleaseMetadata,
  AppUpdateModalPhase,
  InstalledAndroidVersion,
} from '@/src/features/app-update/types';

type AppUpdateModalProps = {
  visible: boolean;
  canRetryInstall: boolean;
  phase: AppUpdateModalPhase;
  latestRelease: AndroidReleaseMetadata | null;
  installedVersion: InstalledAndroidVersion | null;
  progress: number;
  errorMessage: string | null;
  onDismiss: () => void;
  onConfirmDownload: () => void;
  onRetryInstall: () => void;
  onOpenBrowser: () => void;
  onOpenUnknownSourcesSettings: () => void;
};

function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export function AppUpdateModal({
  visible,
  canRetryInstall,
  phase,
  latestRelease,
  installedVersion,
  progress,
  errorMessage,
  onDismiss,
  onConfirmDownload,
  onRetryInstall,
  onOpenBrowser,
  onOpenUnknownSourcesSettings,
}: AppUpdateModalProps) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);

  if (!latestRelease || !installedVersion) {
    return null;
  }

  const isRequired = latestRelease.required;
  const canDismiss = !isRequired && phase !== 'downloading' && phase !== 'verifying';
  const progressPercent = `${Math.max(0, Math.min(100, Math.round(progress * 100)))}%`;
  const progressWidth = progressPercent as DimensionValue;

  let title = 'Atualização disponível';
  let description =
    'Existe uma nova APK Android disponível para este aparelho.';

  if (phase === 'downloading') {
    title = 'Baixando atualização';
    description = 'A APK está sendo baixada para iniciar a instalação em seguida.';
  } else if (phase === 'verifying') {
    title = 'Verificando atualização';
    description = 'Aguarde enquanto o app confere o arquivo antes de abrir o instalador.';
  } else if (phase === 'downloaded') {
    title = 'APK pronta para instalar';
    description =
      'Se o instalador não aparecer, toque em "Abrir instalador". O app só verifica arquivos baixados por ele.';
  } else if (phase === 'invalid') {
    title = 'Não foi possível confirmar a atualização';
    description = 'Toque em "Tentar novamente" para consultar a versão atual e baixar de novo.';
  } else if (phase === 'error') {
    title = 'Não foi possível atualizar';
    description =
      'Tente novamente. Se baixar pelo navegador, o app não poderá verificar o arquivo.';
  }

  return (
    <Modal
      animationType="fade"
      transparent
      visible={visible}
      onRequestClose={() => {
        if (canDismiss) {
          onDismiss();
        }
      }}
    >
      <View style={styles.overlay}>
        <Card style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>

          <View style={styles.infoGrid}>
            <View style={styles.infoBlock}>
              <Text style={styles.infoLabel}>Versão instalada</Text>
              <Text style={styles.infoValue}>
                {installedVersion.versionName} ({installedVersion.buildNumber || 'sem build'})
              </Text>
            </View>
            <View style={styles.infoBlock}>
              <Text style={styles.infoLabel}>Nova versão</Text>
              <Text style={styles.infoValue}>
                {latestRelease.versionName} ({latestRelease.buildNumber})
              </Text>
            </View>
            <View style={styles.infoBlock}>
              <Text style={styles.infoLabel}>Tamanho</Text>
              <Text style={styles.infoValue}>
                {formatFileSize(latestRelease.fileSizeBytes)}
              </Text>
            </View>
            <View style={styles.infoBlock}>
              <Text style={styles.infoLabel}>Publicada em</Text>
              <Text style={styles.infoValue}>
                {latestRelease.publishedAt
                  ? new Date(latestRelease.publishedAt).toLocaleString('pt-BR')
                  : 'Não informado'}
              </Text>
            </View>
          </View>

          <View style={styles.changelogBlock}>
            <Text style={styles.changelogLabel}>Changelog</Text>
            <ScrollView contentContainerStyle={styles.changelogScrollContent} style={styles.changelogScroll}>
              <Text style={styles.changelogText}>
                {latestRelease.changelog?.trim() || 'Sem anotações para esta versão.'}
              </Text>
            </ScrollView>
          </View>

          {phase === 'downloading' || phase === 'verifying' ? (
            <View style={styles.progressBlock}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: progressWidth,
                      backgroundColor: colors.brand.primary,
                    },
                  ]}
                />
              </View>
              <Text style={styles.progressLabel}>{progressPercent}</Text>
            </View>
          ) : null}

          {errorMessage ? (
            <Text style={styles.errorMessage}>{errorMessage}</Text>
          ) : null}

          <View style={styles.actions}>
            {phase === 'available' ? (
              <>
                {canDismiss ? (
                  <Button block label="Agora não" variant="ghost" onPress={onDismiss} />
                ) : null}
                <Button block label="Atualizar" onPress={onConfirmDownload} />
              </>
            ) : null}

            {phase === 'downloading' ? (
              <Button block disabled label="Baixando APK..." />
            ) : null}

            {phase === 'verifying' ? (
              <Button block disabled label="Verificando APK..." />
            ) : null}

            {phase === 'downloaded' || phase === 'error' || phase === 'invalid' ? (
              <>
                {canRetryInstall ? (
                  <Button block label="Abrir instalador" onPress={onRetryInstall} />
                ) : (
                  <Button block label="Tentar novamente" onPress={onConfirmDownload} />
                )}
                {phase === 'error' ? (
                  <Button
                    block
                    label="Abrir configuração de instalação"
                    variant="ghost"
                    onPress={onOpenUnknownSourcesSettings}
                  />
                ) : null}
                {phase !== 'invalid' ? (
                  <Button
                    block
                    label="Baixar pelo navegador"
                    variant="ghost"
                    onPress={onOpenBrowser}
                  />
                ) : null}
                {canDismiss ? (
                  <Button block label="Fechar" variant="ghost" onPress={onDismiss} />
                ) : null}
              </>
            ) : null}
          </View>
        </Card>
      </View>
    </Modal>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: theme.colors.overlay.strong,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    card: {
      width: '100%',
      maxWidth: 460,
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
    infoGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    infoBlock: {
      flexBasis: '47%',
      minWidth: 140,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      borderRadius: 12,
      backgroundColor: theme.colors.background.surface,
      padding: spacing.sm,
      gap: spacing.xxs,
    },
    infoLabel: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
      textTransform: 'uppercase',
    },
    infoValue: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
    },
    changelogBlock: {
      gap: spacing.xs,
    },
    changelogLabel: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
      textTransform: 'uppercase',
    },
    changelogScroll: {
      maxHeight: 120,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      borderRadius: 12,
      backgroundColor: theme.colors.background.surface,
    },
    changelogScrollContent: {
      padding: spacing.sm,
    },
    changelogText: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
    },
    progressBlock: {
      gap: spacing.xs,
    },
    progressTrack: {
      height: 10,
      borderRadius: 999,
      overflow: 'hidden',
      backgroundColor: theme.colors.background.surface,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
    },
    progressLabel: {
      ...typography.textStyles.caption,
      color: theme.colors.text.secondary,
      textAlign: 'right',
    },
    errorMessage: {
      ...typography.textStyles.caption,
      color: theme.colors.status.error,
    },
    actions: {
      gap: spacing.sm,
    },
  });
