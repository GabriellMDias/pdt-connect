import { type RefObject } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { useAppTheme, useThemedStyles, type AppTheme } from '@/src/theme/theme-provider';
import { radii, spacing, typography } from '@/src/theme/tokens';

type MovementMetricFieldProps = {
  label: string;
  value: string;
  editable?: boolean;
  keyboardType?: KeyboardTypeOptions;
  onChangeText?: (value: string) => void;
  onFocus?: () => void;
  onSubmitEditing?: () => void;
  inputRef?: RefObject<TextInput | null>;
  error?: string | null;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

export function MovementMetricField({
  label,
  value,
  editable = true,
  keyboardType = 'number-pad',
  onChangeText,
  onFocus,
  onSubmitEditing,
  inputRef,
  error,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: MovementMetricFieldProps) {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.metricField}>
      <Text style={styles.metricLabel}>{label}</Text>
      <TextInput
        ref={inputRef}
        accessibilityHint={accessibilityHint}
        accessibilityLabel={accessibilityLabel ?? label}
        editable={editable}
        keyboardType={keyboardType}
        placeholder={label}
        placeholderTextColor={
          editable ? theme.colors.text.placeholder : theme.colors.text.muted
        }
        style={[
          styles.metricInput,
          editable ? styles.metricInputEditable : styles.metricInputReadonly,
          error ? styles.metricInputError : null,
        ]}
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        onSubmitEditing={onSubmitEditing}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    metricField: {
      flex: 1,
      gap: spacing.xxs,
    },
    metricLabel: {
      ...typography.textStyles.caption,
      color: theme.colors.text.primary,
    },
    metricInput: {
      height: 56,
      borderRadius: radii.md,
      paddingHorizontal: spacing.sm,
      color: theme.colors.text.primary,
      fontSize: 15,
    },
    metricInputEditable: {
      borderWidth: 2,
      borderColor: theme.colors.border.strong,
      backgroundColor: theme.colors.background.surface,
    },
    metricInputReadonly: {
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      backgroundColor: theme.colors.background.surfaceMuted,
      color: theme.colors.text.muted,
    },
    metricInputError: {
      borderColor: theme.colors.status.error,
    },
    errorText: {
      ...typography.textStyles.caption,
      color: theme.colors.status.error,
    },
  });
