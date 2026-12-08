import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, AppState, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, type TextInputProps, type TextStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
type Tone = 'title' | 'heading' | 'body' | 'muted' | 'label';

export function Label({ children, tone = 'body', style }: {
  children: ReactNode; tone?: Tone; style?: TextStyle;
}) {
  const theme = useTheme();
  const tones: Record<Tone, TextStyle> = {
    title: { fontSize: 34, lineHeight: 39, fontWeight: '700', letterSpacing: -1.1 },
    heading: { fontSize: 19, lineHeight: 25, fontWeight: '700' },
    body: { fontSize: 16, lineHeight: 23 },
    muted: { fontSize: 14, lineHeight: 20, color: theme.secondary },
    label: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: theme.secondary },
  };
  return <Text accessibilityRole={tone === 'heading' || tone === 'title' ? 'header' : undefined}
    style={[{ color: theme.text }, tones[tone], style]}>{children}</Text>;
}

export function Screen({ children, top = false }: { children: ReactNode; top?: boolean }) {
  const theme = useTheme();
  return (
    <SafeAreaView edges={top ? ['top', 'left', 'right'] : ['bottom', 'left', 'right']}
      style={{ flex: 1, backgroundColor: theme.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.screen}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Heading({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return <View style={styles.heading}>
    <View style={{ flex: 1, gap: 3 }}>
      <Label tone="title">{title}</Label>
      {!!detail && <Label tone="muted">{detail}</Label>}
    </View>
    {action}
  </View>;
}

export function Card({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>{children}</View>;
}

export function Button({ label, onPress, icon, variant = 'primary', disabled = false }: {
  label: string; onPress: () => void; icon?: IconName; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean;
}) {
  const theme = useTheme();
  const primary = variant === 'primary';
  const color = primary ? theme.onBrand : variant === 'danger' ? theme.danger : theme.text;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, {
      backgroundColor: primary ? theme.brand : theme.surface,
      borderColor: primary ? theme.brand : theme.border,
      opacity: disabled ? 0.5 : pressed ? 0.72 : 1,
    }]}>
    {!!icon && <Ionicons name={icon} size={18} color={color} />}
    <Text style={{ color, fontWeight: '700', fontSize: 14, textAlign: 'center', flexShrink: 1 }}>{label}</Text>
  </Pressable>;
}

export function IconButton({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const theme = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.icon, { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.65 : 1 }]}>
    <Ionicons name={icon} size={22} color={theme.text} />
  </Pressable>;
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const theme = useTheme();
  return <View style={{ gap: 5 }}>
    <Label tone="label">{label}</Label>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={theme.muted}
      style={[styles.field, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface },
        props.multiline && { minHeight: 100, textAlignVertical: 'top' }, style]} />
  </View>;
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Select<T extends string>({ label, value, options, onChange, empty }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (option: T) => void; empty?: string;
}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const state = AppState.addEventListener('change', (value) => {
      if (value === 'background') setVisible(false);
    });
    return () => state.remove();
  }, [visible]);
  const current = options.find((option) => option.value === value)?.label ?? empty ?? 'Choose…';
  const theme = useTheme();
  return <View style={{ gap: 5 }}>
    <Label tone="label">{label}</Label>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${current}`} onPress={() => setVisible(true)}
      style={[styles.field, styles.select, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Label style={{ flex: 1 }}>{current}</Label>
      <Ionicons name="chevron-down" size={18} color={theme.secondary} />
    </Pressable>
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
      <View style={styles.scrim}>
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <Label tone="heading">{label}</Label>
          <ScrollView keyboardShouldPersistTaps="handled">
            {options.map((option) => <Pressable key={option.value} accessibilityRole="button"
              accessibilityState={{ selected: option.value === value }}
              onPress={() => { onChange(option.value); setVisible(false); }}
              style={[styles.option, option.value === value && { backgroundColor: theme.selected }]}>
              <Label>{option.label}</Label>
            </Pressable>)}
          </ScrollView>
          <Button label={en.common.cancel} variant="secondary" onPress={() => setVisible(false)} />
        </View>
      </View>
    </Modal>
  </View>;
}

export const optionList = <T extends string>(values: readonly T[]) => values.map((value) => ({ label: value, value }));

export function ListRow({ title, detail, icon, onPress }: { title: string; detail?: string; icon: IconName; onPress: () => void }) {
  const theme = useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) =>
    [styles.listRow, { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.68 : 1 }]}>
    <View style={[styles.tile, { backgroundColor: theme.selected }]}>
      <Ionicons name={icon} size={20} color={theme.onSelected} />
    </View>
    <View style={{ flex: 1, gap: 3 }}>
      <Label style={{ fontWeight: '700' }}>{title}</Label>
      {!!detail && <Label tone="muted">{detail}</Label>}
    </View>
    <Ionicons name="chevron-forward" size={17} color={theme.muted} />
  </Pressable>;
}

export function Empty({ title, detail, icon = 'file-tray-outline' }: { title: string; detail?: string; icon?: IconName }) {
  const theme = useTheme();
  return <View style={[styles.empty, { backgroundColor: theme.surface, borderColor: theme.border }]}>
    <View style={[styles.tile, { backgroundColor: theme.selected }]}><Ionicons name={icon} color={theme.onSelected} size={22} /></View>
    <Label tone="heading" style={{ textAlign: 'center' }}>{title}</Label>
    {!!detail && <Label tone="muted" style={{ textAlign: 'center' }}>{detail}</Label>}
  </View>;
}

export function QueryState({ error, retry }: { error: string; retry: () => void }) {
  const theme = useTheme();
  if (error) return <Card>
    <Label tone="heading">Could not load records</Label>
    <Label tone="muted">{error}</Label>
    <Button label={en.common.retry} variant="secondary" onPress={retry} />
  </Card>;
  return <ActivityIndicator accessibilityLabel={en.common.loading} color={theme.text} style={{ padding: 24 }} />;
}

const styles = StyleSheet.create({
  screen: { gap: 16, padding: 18, paddingBottom: 30, width: '100%', maxWidth: 800, alignSelf: 'center' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  card: { padding: 16, gap: 12, borderRadius: 16, borderWidth: 1 },
  button: { minHeight: 48, minWidth: 48, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  icon: { minHeight: 48, minWidth: 48, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  field: { minHeight: 48, borderRadius: 11, borderWidth: 1, paddingVertical: 11, paddingHorizontal: 12, fontSize: 16 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scrim: { flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 24 },
  sheet: { padding: 18, borderRadius: 18, gap: 12, maxHeight: '80%', width: '100%', maxWidth: 520, alignSelf: 'center' },
  option: { minHeight: 48, padding: 12, borderRadius: 8, justifyContent: 'center' },
  listRow: { padding: 13, minHeight: 68, borderWidth: 1, borderRadius: 14, flexDirection: 'row', gap: 12, alignItems: 'center' },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  empty: { padding: 22, alignItems: 'center', gap: 8, borderRadius: 16, borderWidth: 1 },
});

