import {
  Button,
  Card,
  Input,
  Select,
  type SelectOption,
} from "@/src/components/ui";
import { useAuthStore } from "@/src/features/auth/store/use-auth-store";
import { DEV_LOCAL_SEED_ENABLED } from "@/src/features/dev-seed/config";
import {
  getReadableDeviceModel,
  loadDeviceNameSettingsState,
  saveCustomizedDeviceName,
} from "@/src/features/device-auth/services/device-metadata.service";
import {
  getDeviceNameValidationError,
  MOBILE_DEVICE_NAME_MAX_LENGTH,
} from "@/src/features/device-auth/services/device-name-policy";
import { syncPendingDeviceNameBestEffort } from "@/src/features/device-auth/services/device-name-sync.service";
import { FeatureScreenLayout } from "@/src/features/shared/components/feature-screen-layout";
import { getSyncBackgroundDescription } from "@/src/features/sync/background/sync-scheduler";
import {
  StoreSelectorModal,
  getSelectableSyncStores,
} from "@/src/features/sync/components/store-selector-modal";
import { SyncJobStatusCard } from "@/src/features/sync/components/sync-job-status-card";
import type { AppThemeMode } from "@/src/theme/colors";
import {
  useAppTheme,
  useThemedStyles,
  type AppTheme,
} from "@/src/theme/theme-provider";
import { spacing, typography } from "@/src/theme/tokens";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

type SettingsToggleRowProps = {
  title: string;
  helper: string;
  value: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  onValueChange: (value: boolean) => void;
};

function SettingsToggleRow({
  title,
  helper,
  value,
  disabled = false,
  accessibilityLabel,
  onValueChange,
}: SettingsToggleRowProps) {
  const { colors, isDark } = useAppTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleCopy}>
        <Text style={styles.toggleTitle}>{title}</Text>
        <Text style={styles.toggleHelper}>{helper}</Text>
      </View>
      <Switch
        accessibilityLabel={accessibilityLabel ?? title}
        disabled={disabled}
        thumbColor={
          value ? colors.text.onAccent : isDark ? "#F3F4F6" : "#FFFFFF"
        }
        trackColor={{
          false: isDark ? "#6B7280" : "#9CA3AF",
          true: colors.brand.primary,
        }}
        value={value}
        onValueChange={onValueChange}
      />
    </View>
  );
}

export function SettingsScreen() {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const deviceNameScreenActiveRef = useRef(true);
  const availableStores = useAuthStore((state) => state.availableStores);
  const currentUserId = useAuthStore((state) => state.currentUser?.id ?? null);
  const currentStoreId = useAuthStore((state) => state.currentStoreId);
  const currentStore = useAuthStore((state) => state.currentStore);
  const autoTransmitEnabled = useAuthStore(
    (state) => state.autoTransmitEnabled,
  );
  const quantityAutoDecimalShift = useAuthStore(
    (state) => state.quantityAutoDecimalShift,
  );
  const appTheme = useAuthStore((state) => state.appTheme);
  const errorMessage = useAuthStore((state) => state.errorMessage);
  const syncAppData = useAuthStore((state) => state.syncAppData);
  const setAutoTransmitEnabled = useAuthStore(
    (state) => state.setAutoTransmitEnabled,
  );
  const setAppTheme = useAuthStore((state) => state.setAppTheme);
  const setQuantityAutoDecimalShift = useAuthStore(
    (state) => state.setQuantityAutoDecimalShift,
  );

  const [storeModalVisible, setStoreModalVisible] = useState(false);
  const [deviceName, setDeviceName] = useState("");
  const [deviceModel, setDeviceModel] = useState<string | null>(
    getReadableDeviceModel(),
  );
  const [loadingDeviceName, setLoadingDeviceName] = useState(true);
  const [savingDeviceName, setSavingDeviceName] = useState(false);
  const [deviceNameError, setDeviceNameError] = useState<string | null>(null);
  const [deviceNameMessage, setDeviceNameMessage] = useState<string | null>(
    null,
  );
  const [savingTransmissionPreference, setSavingTransmissionPreference] =
    useState(false);
  const [transmissionPreferenceError, setTransmissionPreferenceError] =
    useState<string | null>(null);
  const [savingQuantityPreference, setSavingQuantityPreference] =
    useState(false);
  const [quantityPreferenceError, setQuantityPreferenceError] = useState<
    string | null
  >(null);
  const [pendingStoreId, setPendingStoreId] = useState<number | null>(
    currentStoreId,
  );

  useEffect(() => {
    setPendingStoreId(currentStoreId);
  }, [currentStoreId]);

  useEffect(() => {
    let active = true;
    deviceNameScreenActiveRef.current = true;
    setLoadingDeviceName(true);
    void loadDeviceNameSettingsState()
      .then((state) => {
        if (!active) return;
        setDeviceName(state.name);
        setDeviceModel(state.modelName);
        setDeviceNameError(null);
      })
      .catch((error) => {
        if (!active) return;
        setDeviceNameError(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar o nome do dispositivo.",
        );
      })
      .finally(() => {
        if (active) setLoadingDeviceName(false);
      });

    return () => {
      active = false;
      deviceNameScreenActiveRef.current = false;
    };
  }, []);

  const selectableStores = useMemo(
    () => getSelectableSyncStores(availableStores),
    [availableStores],
  );
  const themeOptions = useMemo<SelectOption<AppThemeMode>[]>(
    () => [
      {
        value: "dark",
        label: "Dark",
      },
      {
        value: "light",
        label: "Light",
      },
    ],
    [],
  );

  async function handleConfirmSync() {
    if (!pendingStoreId) return;

    const storeId = pendingStoreId;
    setStoreModalVisible(false);
    await syncAppData(storeId, "settings_sync");
  }

  async function handleSaveDeviceName() {
    if (savingDeviceName) return;

    const validationError = getDeviceNameValidationError(deviceName);
    if (validationError) {
      setDeviceNameError(validationError);
      setDeviceNameMessage(null);
      return;
    }

    setSavingDeviceName(true);
    setDeviceNameError(null);
    setDeviceNameMessage(null);
    try {
      const preference = await saveCustomizedDeviceName(deviceName);
      setDeviceName(preference.name);
      setDeviceNameMessage(
        "Nome salvo neste aparelho. O envio ao PDT Connect ocorrerá quando houver conexão.",
      );
      void syncPendingDeviceNameBestEffort().then((result) => {
        if (deviceNameScreenActiveRef.current && result === "synced") {
          setDeviceNameMessage("Nome salvo e enviado ao PDT Connect.");
        }
      });
    } catch (error) {
      setDeviceNameError(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o nome do dispositivo.",
      );
    } finally {
      setSavingDeviceName(false);
    }
  }

  async function handleQuantityPreferenceChange(enabled: boolean) {
    if (savingQuantityPreference) return;

    setSavingQuantityPreference(true);
    setQuantityPreferenceError(null);
    try {
      await setQuantityAutoDecimalShift(enabled);
    } catch (error) {
      setQuantityPreferenceError(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar a preferência de quantidade.",
      );
    } finally {
      setSavingQuantityPreference(false);
    }
  }

  async function handleTransmissionPreferenceChange(enabled: boolean) {
    if (savingTransmissionPreference) return;

    setSavingTransmissionPreference(true);
    setTransmissionPreferenceError(null);
    try {
      await setAutoTransmitEnabled(enabled);
    } catch (error) {
      setTransmissionPreferenceError(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar a preferência de transmissão.",
      );
    } finally {
      setSavingTransmissionPreference(false);
    }
  }

  return (
    <>
      <FeatureScreenLayout
        contentContainerStyle={styles.screenContent}
        onBackPress={() => router.back()}
        scrollable
        title="Configurações"
      >
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Identificação do dispositivo</Text>

          <Input
            autoCapitalize="words"
            autoCorrect={false}
            editable={!loadingDeviceName && !savingDeviceName}
            errorText={deviceNameError ?? undefined}
            helperText="Nome usado para identificar este aparelho no PDT Connect."
            label="Nome do dispositivo"
            maxLength={MOBILE_DEVICE_NAME_MAX_LENGTH}
            returnKeyType="done"
            value={deviceName}
            onChangeText={(value) => {
              setDeviceName(value);
              setDeviceNameError(null);
              setDeviceNameMessage(null);
            }}
            onSubmitEditing={() => {
              void handleSaveDeviceName();
            }}
          />

          <View style={styles.deviceNameActions}>
            <Button
              block
              disabled={loadingDeviceName || !deviceName.trim()}
              label="Salvar nome"
              loading={savingDeviceName}
              onPress={() => {
                void handleSaveDeviceName();
              }}
            />

            {deviceModel ? (
              <Button
                block
                disabled={loadingDeviceName || savingDeviceName}
                label="Usar modelo do aparelho"
                variant="ghost"
                onPress={() => {
                  setDeviceName(deviceModel);
                  setDeviceNameError(null);
                  setDeviceNameMessage(null);
                }}
              />
            ) : null}
          </View>

          {deviceNameMessage ? (
            <Text style={styles.successText}>{deviceNameMessage}</Text>
          ) : null}
        </Card>

        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Sincronização</Text>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Loja atual</Text>
            <Text style={styles.infoValue}>
              {currentStore
                ? `${currentStore.id} - ${currentStore.description}`
                : "Nenhuma loja selecionada"}
            </Text>
          </View>

          <SyncJobStatusCard userId={currentUserId} />

          <Button
            block
            disabled={selectableStores.length === 0}
            label="Sincronizar"
            onPress={() => {
              setPendingStoreId(
                currentStoreId ?? selectableStores[0]?.id ?? null,
              );
              setStoreModalVisible(true);
            }}
          />
        </Card>

        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Tema</Text>
          <Select
            helper="Dark é o padrão. Use Light para testar a base nova de tema."
            options={themeOptions}
            value={appTheme}
            onChange={(value) => {
              void setAppTheme(value);
            }}
          />
        </Card>

        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Transmissão</Text>

          <SettingsToggleRow
            accessibilityLabel="Transmissão automática do app"
            disabled={savingTransmissionPreference || currentUserId == null}
            helper="Quando ativado, cada rotina pode tentar transmitir logo após salvar, sem depender exclusivamente do botão Transmitir."
            title="Transmissão automática do app"
            value={autoTransmitEnabled}
            onValueChange={(value) => {
              void handleTransmissionPreferenceChange(value);
            }}
          />

          {transmissionPreferenceError ? (
            <Text style={styles.errorText}>{transmissionPreferenceError}</Text>
          ) : null}
        </Card>

        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Digitação de quantidades</Text>

          <SettingsToggleRow
            accessibilityLabel="Preencher casas decimais automaticamente"
            disabled={savingQuantityPreference || currentUserId == null}
            helper="Quando ativado, os números digitados são posicionados automaticamente nas casas decimais."
            title="Preencher casas decimais automaticamente"
            value={quantityAutoDecimalShift}
            onValueChange={(value) => {
              void handleQuantityPreferenceChange(value);
            }}
          />

          {quantityPreferenceError ? (
            <Text style={styles.errorText}>{quantityPreferenceError}</Text>
          ) : null}
        </Card>

        {DEV_LOCAL_SEED_ENABLED ? (
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Debug de performance</Text>
            <Text style={styles.cardText}>
              Gere massa local, acompanhe contagens, transmita por rotina e abra
              rapidamente as telas operacionais para testar volume.
            </Text>

            <Button
              block
              label="Abrir debug"
              onPress={() => {
                router.push("/debug-performance" as never);
              }}
            />
          </Card>
        ) : null}

        {errorMessage ? (
          <Text style={styles.errorText}>{errorMessage}</Text>
        ) : null}
      </FeatureScreenLayout>

      <StoreSelectorModal
        confirmLabel="Sincronizar"
        description={getSyncBackgroundDescription()}
        errorMessage={errorMessage}
        selectedStoreId={pendingStoreId}
        stores={selectableStores}
        title="Selecionar loja"
        visible={storeModalVisible}
        onClose={() => {
          setStoreModalVisible(false);
        }}
        onConfirm={() => {
          void handleConfirmSync();
        }}
        onSelectStore={setPendingStoreId}
      />
    </>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    screenContent: {
      gap: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    card: {
      gap: spacing.md,
    },
    cardTitle: {
      ...typography.textStyles.title,
      color: theme.colors.text.primary,
    },
    cardText: {
      ...typography.textStyles.body,
      color: theme.colors.text.secondary,
    },
    infoRow: {
      gap: 4,
    },
    infoLabel: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
      textTransform: "uppercase",
    },
    infoValue: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
    },
    deviceNameActions: {
      gap: spacing.sm,
    },
    toggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.md,
      minHeight: 56,
      borderRadius: 12,
    },
    toggleCopy: {
      flex: 1,
      gap: 4,
    },
    toggleTitle: {
      ...typography.textStyles.bodyStrong,
      color: theme.colors.text.primary,
    },
    toggleHelper: {
      ...typography.textStyles.caption,
      color: theme.colors.text.secondary,
    },
    footerText: {
      ...typography.textStyles.caption,
      color: theme.colors.text.muted,
    },
    errorText: {
      ...typography.textStyles.caption,
      color: theme.colors.badge.error.text,
    },
    successText: {
      ...typography.textStyles.caption,
      color: theme.colors.badge.success.text,
    },
  });
