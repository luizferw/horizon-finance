import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, type } from '@/theme';

/** Horizon's mark: the horizon line with the sun just above it. */
export function Mark({ size = 56 }: { size?: number }) {
  const sun = Math.round(size * 0.26);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end', gap: Math.round(size * 0.08) }}>
      <View style={{ width: sun, height: sun, borderRadius: sun, backgroundColor: colors.ink }} />
      <View style={{ width: size, height: Math.round(size * 0.12), borderRadius: 999, backgroundColor: colors.ink }} />
    </View>
  );
}

function Button({ label, onPress, quiet }: { label: string; onPress: () => void; quiet?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [styles.button, quiet && styles.quiet, pressed && { transform: [{ scale: 0.97 }] }]}
    >
      <Text style={[type.strong, { color: quiet ? colors.ink : colors.bg }]}>{label}</Text>
    </Pressable>
  );
}

function Screen({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={styles.screen}>
        <View style={styles.center}>{children}</View>
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
    </View>
  );
}

export function LockScreen({ message, onUnlock }: { message: string | null; onUnlock: () => void }) {
  return (
    <Screen action={<Button label="Unlock" onPress={onUnlock} />}>
      <Mark />
      <Text style={[type.heading, styles.ink]}>Horizon is locked</Text>
      <Text style={[type.body, styles.ink2]}>{message ?? 'Use your fingerprint or screen lock to see your numbers.'}</Text>
    </Screen>
  );
}

export function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen action={<Button label="Try again" onPress={onRetry} quiet />}>
      <Mark size={40} />
      <Text style={[type.heading, styles.ink]}>{"Can't reach Horizon"}</Text>
      <Text style={[type.body, styles.ink2]}>Check the connection. Your numbers are on the server, nothing is lost.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 40, paddingBottom: 48 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  action: { width: '100%' },
  ink: { color: colors.ink, textAlign: 'center' },
  ink2: { color: colors.ink2, textAlign: 'center' },
  button: { height: 56, borderRadius: 999, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  quiet: { backgroundColor: colors.raised },
});
