import { forwardRef, useId, useState, type ComponentRef } from 'react';
import {
  StyleSheet,
  TextInput,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

export type TextFieldProps = Omit<TextInputProps, 'style'> & {
  /** Alanın ÜSTÜNDE görünen etiket (yer tutucu değil). */
  label: string;
  /** Etiketin altında kısa yardım metni. */
  hint?: string;
  /** Alanın altında gösterilen hata; ekran okuyucuya duyurulur. */
  error?: string | null;
  containerStyle?: ViewStyle;
  inputStyle?: TextStyle;
  /** BNA Input ile uyumluluk: 'textarea' çok satırlı alan üretir. */
  type?: 'input' | 'textarea';
  rows?: number;
};

/**
 * Yanında metin alanı. BNA `Input` yerine kullanılır çünkü:
 * - etiket alanın üstünde ve tam genişlikte (kesilmez, sistem yazı büyütmesiyle büyür),
 * - beyaz kart üstünde de görünen belirgin bir kenarlık ve odak durumu vardır,
 * - tüm alan dokunulabilir; yer tutucu metin gerçek değerle karışmayacak kadar soluktur.
 */
export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(
  function TextField(
    {
      label,
      hint,
      error,
      containerStyle,
      inputStyle,
      type = 'input',
      rows = 4,
      onFocus,
      onBlur,
      editable = true,
      ...props
    },
    ref
  ) {
    const [focused, setFocused] = useState(false);
    const errorId = useId();
    const multiline = type === 'textarea';

    return (
      <View style={[styles.container, containerStyle]}>
        <Text style={styles.label} nativeID={`${errorId}-label`}>
          {label}
        </Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={hint}
          aria-labelledby={`${errorId}-label`}
          aria-invalid={!!error}
          editable={editable}
          multiline={multiline}
          numberOfLines={multiline ? rows : undefined}
          placeholderTextColor={brand.inkMuted + '99'}
          selectionColor={brand.petrol}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            multiline && { minHeight: rows * 28 + spacing.lg, textAlignVertical: 'top' },
            focused && styles.inputFocused,
            !!error && styles.inputError,
            !editable && styles.inputDisabled,
            inputStyle,
          ]}
          {...props}
        />
        {error ? (
          <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: { gap: spacing.xs, alignSelf: 'stretch' },
  label: { ...typography.body, fontWeight: '600', color: brand.ink },
  hint: { ...typography.caption, color: brand.inkMuted },
  input: {
    ...typography.body,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: brand.inkMuted + '80',
    backgroundColor: brand.white,
    color: brand.ink,
  },
  inputFocused: { borderColor: brand.petrol, borderWidth: 2 },
  inputError: { borderColor: brand.danger, borderWidth: 2 },
  inputDisabled: { opacity: 0.6 },
  error: { ...typography.caption, color: brand.danger, fontWeight: '600' },
});
