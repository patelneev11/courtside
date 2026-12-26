import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type { AuthSession } from "../api/auth";
import type { Theme } from "../theme";

interface SignedInScreenProps {
  theme: Theme;
  session: AuthSession;
  onSignOut: () => Promise<void>;
}

export function SignedInScreen({ theme, session, onSignOut }: SignedInScreenProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setBusy(true);
    setError(null);
    try {
      await onSignOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const titleColor = theme.scheme === "light" ? theme.accent : theme.text;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: theme.accent }]}>
          <Text style={[styles.badgeText, { color: theme.onAccent }]}>PLAYER</Text>
        </View>
        <Text style={[styles.title, { color: titleColor }]}>Welcome to Courtside</Text>
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          Your account is active and synced with the Courtside backend.
        </Text>
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: theme.scheme === "dark" ? theme.accent : theme.border,
          },
        ]}
      >
        <View style={styles.row}>
          <Text style={[styles.label, { color: theme.textMuted }]}>SIGNED IN AS</Text>
          <Text testID="signed-in-email" style={[styles.value, { color: theme.text }]}>
            {session.user.email}
          </Text>
        </View>
      </View>

      {error ? (
        <View
          accessibilityRole="alert"
          style={[styles.errorBanner, { backgroundColor: theme.errorSurface }]}
        >
          <Text style={[styles.errorText, { color: theme.primary }]}>{error}</Text>
        </View>
      ) : null}

      <Pressable
        testID="sign-out-button"
        accessibilityRole="button"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={handleSignOut}
        style={({ pressed }) => [
          styles.signOutButton,
          {
            borderColor: theme.border,
            opacity: busy ? 0.5 : pressed ? 0.8 : 1,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={theme.text} />
        ) : (
          <Text style={[styles.signOutText, { color: theme.text }]}>Sign out</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    gap: 20,
  },
  header: {
    gap: 10,
    alignItems: "flex-start",
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  row: {
    gap: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.9,
  },
  value: {
    fontSize: 16,
    fontWeight: "500",
  },
  signOutButton: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  signOutText: {
    fontSize: 16,
    fontWeight: "500",
  },
  errorBanner: {
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  errorText: {
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 20,
  },
});
