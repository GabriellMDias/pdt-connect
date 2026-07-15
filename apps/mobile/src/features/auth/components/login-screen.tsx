import { useRef, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Input } from '@/src/components/ui';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import { layout, spacing, typography } from '@/src/theme/tokens';
import {
  useThemedStyles,
  type AppTheme,
} from '@/src/theme/theme-provider';

const WEB_LOGIN_LOGO = require('../../../../assets/images/web-login-logo.png');

export function LoginScreen() {
  const styles = useThemedStyles(createStyles);
  const login = useAuthStore((state) => state.login);
  const isLoggingIn = useAuthStore((state) => state.isLoggingIn);
  const errorMessage = useAuthStore((state) => state.errorMessage);
  const usersSynced = useAuthStore((state) => state.usersSynced);
  const usersLastSyncedAt = useAuthStore((state) => state.usersLastSyncedAt);
  const appTheme = useAuthStore((state) => state.appTheme);
  const setAppTheme = useAuthStore((state) => state.setAppTheme);
  const clearErrorMessage = useAuthStore((state) => state.clearErrorMessage);
  const startSyncWithoutSession = useAuthStore(
    (state) => state.startSyncWithoutSession,
  );

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [localMessage, setLocalMessage] = useState<string | null>(null);
  const [isStartingSync, setIsStartingSync] = useState(false);
  const passwordInputRef = useRef<TextInput>(null);

  const syncLabel = usersSynced
    ? `Última sincronização: ${usersLastSyncedAt ? new Date(usersLastSyncedAt).toLocaleString('pt-BR') : 'concluída'}`
    : 'Última sincronização: ainda não realizada';

  const isBusy = isLoggingIn || isStartingSync;
  const shouldUseKeyboardAvoidingView = Platform.OS === 'ios';

  async function handleSubmitLogin() {
    setLocalMessage(null);
    await login(identifier, password);
  }

  function clearFeedback() {
    setLocalMessage(null);
    clearErrorMessage();
  }

  async function handleThemeToggle() {
    try {
      await setAppTheme(appTheme === 'dark' ? 'light' : 'dark');
    } catch {
      setLocalMessage('Não foi possível salvar o tema selecionado.');
    }
  }

  async function handleStartSync() {
    if (isStartingSync) return;
    setIsStartingSync(true);
    setLocalMessage(null);
    try {
      const started = await startSyncWithoutSession();
      if (!started) {
        setLocalMessage(
          useAuthStore.getState().errorMessage ??
            'Não foi possível iniciar a sincronização.',
        );
      }
    } finally {
      setIsStartingSync(false);
    }
  }

  const content = (
    <Card style={styles.card}>
      <View style={styles.brandBlock}>
        <Image resizeMode="contain" source={WEB_LOGIN_LOGO} style={styles.logo} />
      </View>

      <Text style={styles.title}>Login</Text>

      <View style={styles.formBlock}>
        <Input
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          autoComplete="username"
          editable={!isBusy}
          label="E-mail ou Login VRMaster"
          placeholder="E-mail ou login"
          returnKeyType="next"
          value={identifier}
          blurOnSubmit={false}
          onChangeText={(value) => {
            setIdentifier(value);
            clearFeedback();
          }}
          onSubmitEditing={() => {
            passwordInputRef.current?.focus();
          }}
        />

        <Input
          autoComplete="current-password"
          editable={!isBusy}
          label="Senha"
          placeholder="Senha"
          ref={passwordInputRef}
          returnKeyType="done"
          secureTextEntry
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            clearFeedback();
          }}
          onSubmitEditing={() => {
            void handleSubmitLogin();
          }}
        />

        {localMessage || errorMessage ? (
          <View
            accessibilityLiveRegion="assertive"
            accessibilityRole="alert"
            style={styles.errorBanner}
          >
            <MaterialIcons color="#FEE2E2" name="error-outline" size={24} />
            <Text style={styles.errorText}>{localMessage ?? errorMessage}</Text>
          </View>
        ) : null}

        <Button
          block
          label="Entrar"
          loading={isLoggingIn}
          variant="secondary"
          onPress={() => {
            void handleSubmitLogin();
          }}
        />

        <Button
          block
          label="Sincronizar"
          labelStyle={styles.syncButtonLabel}
          loading={isStartingSync}
          style={styles.syncButton}
          variant="ghost"
          onPress={() => {
            void handleStartSync();
          }}
        />

        <Text style={styles.syncInfo}>{syncLabel}</Text>
      </View>
    </Card>
  );

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.safeArea}>
      <View style={styles.themeSwitchContainer}>
        <Pressable
          accessibilityLabel={
            appTheme === 'dark'
              ? 'Tema escuro ativado. Toque para usar o tema claro.'
              : 'Tema claro ativado. Toque para usar o tema escuro.'
          }
          accessibilityRole="switch"
          accessibilityState={{ checked: appTheme === 'dark' }}
          hitSlop={8}
          style={[
            styles.themeSwitch,
            appTheme === 'dark'
              ? styles.themeSwitchDark
              : styles.themeSwitchLight,
            {
              justifyContent: appTheme === 'dark' ? 'flex-end' : 'flex-start',
            },
          ]}
          onPress={() => {
            void handleThemeToggle();
          }}
        >
          <View
            style={[
              styles.themeThumb,
              appTheme === 'dark' ? styles.themeThumbDark : styles.themeThumbLight,
            ]}
          >
            <MaterialIcons
              color="#FFFFFF"
              name={appTheme === 'dark' ? 'dark-mode' : 'light-mode'}
              size={13}
            />
          </View>
        </Pressable>
      </View>
      {shouldUseKeyboardAvoidingView ? (
        <KeyboardAvoidingView behavior="padding" style={styles.screen}>
          <View style={styles.keyboardContainer}>{content}</View>
        </KeyboardAvoidingView>
      ) : (
        <View style={styles.screen}>
          <View style={styles.keyboardContainer}>{content}</View>
        </View>
      )}
    </SafeAreaView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.isDark ? '#282825' : '#E3E3E3',
  },
  screen: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: layout.screenPaddingHorizontal,
    paddingVertical: layout.screenPaddingVertical,
  },
  keyboardContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  card: {
    gap: spacing.md,
    padding: spacing.xxl,
    borderRadius: 12,
    borderColor: 'rgba(255,255,255,0.10)',
    backgroundColor: '#00553B',
  },
  brandBlock: {
    alignItems: 'center',
  },
  logo: {
    width: '100%',
    maxWidth: 220,
    height: 112,
  },
  title: {
    ...typography.textStyles.title,
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  formBlock: {
    gap: spacing.md,
  },
  syncInfo: {
    ...typography.textStyles.caption,
    color: 'rgba(255,255,255,0.78)',
    textAlign: 'center',
  },
  syncButton: {
    borderColor: 'rgba(255,255,255,0.52)',
    backgroundColor: 'transparent',
  },
  syncButtonLabel: {
    color: '#FFFFFF',
  },
  errorBanner: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: 'rgba(127,29,29,0.88)',
  },
  errorText: {
    ...typography.textStyles.bodyStrong,
    flex: 1,
    color: '#FEE2E2',
  },
  themeSwitchContainer: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    zIndex: 10,
  },
  themeSwitch: {
    width: 48,
    height: 24,
    borderRadius: 999,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  themeSwitchDark: {
    backgroundColor: '#1E3A8A',
  },
  themeSwitchLight: {
    backgroundColor: '#FDE047',
  },
  themeThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeThumbDark: {
    backgroundColor: '#3B82F6',
  },
  themeThumbLight: {
    backgroundColor: '#EAB308',
  },
});
