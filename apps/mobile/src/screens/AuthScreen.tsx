import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { Theme } from "../theme";

interface AuthScreenProps {
  theme: Theme;
  onRequestLink: (email: string) => Promise<void>;
  onCompleteLink: (link: string) => Promise<void>;
  externalError?: string | null;
}

export function AuthScreen({
  theme,
  onRequestLink,
  onCompleteLink,
  externalError,
}: AuthScreenProps) {
  const [step, setStep] = useState<"email" | "check-email">("email");
  const [email, setEmail] = useState("");
  const [signInLink, setSignInLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleError = error ?? externalError ?? null;

  async function handleSendLink() {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onRequestLink(trimmed);
      setStep("check-email");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyLink() {
    const trimmed = signInLink.trim();
    if (!trimmed) {
      setError("Paste the sign-in link from your email to continue.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCompleteLink(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  const titleColor = theme.scheme === "light" ? theme.accent : theme.text;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: theme.primary }]}>COURTSIDE</Text>
          <Text style={[styles.title, { color: titleColor }]}>
            {step === "email" ? "Sign in to Courtside" : "Check your email"}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            {step === "email"
              ? "No password needed. New players get an account automatically."
              : email.trim()
                ? `We sent a sign-in link to ${email.trim().toLowerCase()}. Copy the link and paste it below without opening it in a browser.`
                : "Paste the sign-in link from your email below without opening it in a browser."}
          </Text>
        </View>

        {visibleError ? (
          <View
            accessibilityRole="alert"
            style={[styles.errorBanner, { backgroundColor: theme.errorSurface }]}
          >
            <Text style={[styles.errorText, { color: theme.primary }]}>{visibleError}</Text>
          </View>
        ) : null}

        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surface,
              borderColor: theme.scheme === "dark" ? theme.accent : theme.border,
            },
          ]}
        >
          {step === "email" ? (
            <>
              <View style={styles.field}>
                <Text style={[styles.label, { color: theme.text }]}>Email</Text>
                <TextInput
                  testID="email-input"
                  accessibilityLabel="Email"
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    if (error) setError(null);
                  }}
                  placeholder="player@courtside.app"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  keyboardType="email-address"
                  returnKeyType="send"
                  editable={!busy}
                  onSubmitEditing={handleSendLink}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.background,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />
              </View>

              <Pressable
                testID="send-link-button"
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={handleSendLink}
                style={({ pressed }) => [
                  styles.primaryButton,
                  {
                    backgroundColor: theme.primary,
                    opacity: busy ? 0.5 : pressed ? 0.88 : 1,
                  },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color={theme.onPrimary} />
                ) : (
                  <Text style={[styles.primaryButtonText, { color: theme.onPrimary }]}>
                    Email me a sign-in link
                  </Text>
                )}
              </Pressable>

              <Pressable
                testID="have-link-button"
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  setStep("check-email");
                  setError(null);
                }}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  {
                    borderColor: theme.border,
                    opacity: busy ? 0.5 : pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text style={[styles.secondaryButtonText, { color: theme.text }]}>
                  I already have a sign-in link
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <View style={styles.field}>
                <Text style={[styles.label, { color: theme.text }]}>Sign-in link</Text>
                <TextInput
                  testID="signin-link-input"
                  accessibilityLabel="Sign-in link"
                  value={signInLink}
                  onChangeText={(value) => {
                    setSignInLink(value);
                    if (error) setError(null);
                  }}
                  placeholder="Paste your sign-in link"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  returnKeyType="go"
                  editable={!busy}
                  onSubmitEditing={handleVerifyLink}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.background,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />
              </View>

              <Pressable
                testID="complete-signin-button"
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={handleVerifyLink}
                style={({ pressed }) => [
                  styles.primaryButton,
                  {
                    backgroundColor: theme.primary,
                    opacity: busy ? 0.5 : pressed ? 0.88 : 1,
                  },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color={theme.onPrimary} />
                ) : (
                  <Text style={[styles.primaryButtonText, { color: theme.onPrimary }]}>
                    Continue to Courtside
                  </Text>
                )}
              </Pressable>

              <Pressable
                testID="different-email-button"
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  setStep("email");
                  setSignInLink("");
                  setError(null);
                }}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  {
                    borderColor: theme.border,
                    opacity: busy ? 0.5 : pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text style={[styles.secondaryButtonText, { color: theme.text }]}>
                  Use a different email
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
    gap: 20,
  },
  header: {
    gap: 8,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.4,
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
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 16,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: "500",
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  primaryButton: {
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryButton: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "500",
  },
});
