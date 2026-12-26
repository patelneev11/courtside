import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, useColorScheme, View } from "react-native";
import * as Linking from "expo-linking";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  type AuthSession,
  completeEmailSignIn,
  getApiBaseUrl,
  getSession,
  parseSignInLink,
  requestEmailSignIn,
  signOutSession,
} from "./src/api/auth";
import { AuthScreen } from "./src/screens/AuthScreen";
import { SignedInScreen } from "./src/screens/SignedInScreen";
import { clearSessionCookie, loadSessionCookie, saveSessionCookie } from "./src/storage/session";
import { getTheme } from "./src/theme";

function CourtsideApp() {
  const colorScheme = useColorScheme();
  const theme = getTheme(colorScheme);
  const apiBaseUrl = getApiBaseUrl();

  const [bootstrapping, setBootstrapping] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [sessionCookie, setSessionCookie] = useState<string | null>(null);
  const [deepLinkError, setDeepLinkError] = useState<string | null>(null);
  const sessionRef = useRef<AuthSession | null>(null);
  sessionRef.current = session;

  const handleCompleteLink = useCallback(
    async (link: string) => {
      setDeepLinkError(null);
      const result = await completeEmailSignIn(link, apiBaseUrl);
      await saveSessionCookie(result.sessionCookie);
      setSessionCookie(result.sessionCookie);
      setSession(result.session);
    },
    [apiBaseUrl],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const storedCookie = await loadSessionCookie();
        const existing = await getSession(apiBaseUrl, storedCookie);
        if (!active) return;
        if (existing) {
          setSessionCookie(storedCookie);
          setSession(existing);
        } else if (storedCookie) {
          await clearSessionCookie();
        }
      } catch {
        // Ignore startup network errors and fall back to the sign-in screen.
      } finally {
        if (active) setBootstrapping(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [apiBaseUrl]);

  useEffect(() => {
    if (bootstrapping) return;

    const maybeHandleUrl = (url: string | null) => {
      if (sessionRef.current || !url || !parseSignInLink(url)) return;
      handleCompleteLink(url).catch((err) => {
        setDeepLinkError(err instanceof Error ? err.message : "Could not verify sign-in link.");
      });
    };

    Linking.getInitialURL().then(maybeHandleUrl).catch(() => {});
    const sub = Linking.addEventListener("url", (event) => maybeHandleUrl(event.url));
    return () => sub.remove();
  }, [bootstrapping, handleCompleteLink]);

  const handleRequestLink = useCallback(
    async (email: string) => {
      setDeepLinkError(null);
      await requestEmailSignIn(email, apiBaseUrl);
    },
    [apiBaseUrl],
  );

  const handleSignOut = useCallback(async () => {
    try {
      await signOutSession(apiBaseUrl, sessionCookie);
    } finally {
      await clearSessionCookie();
      setSessionCookie(null);
      setSession(null);
    }
  }, [apiBaseUrl, sessionCookie]);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />
      {bootstrapping ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : session ? (
        <SignedInScreen theme={theme} session={session} onSignOut={handleSignOut} />
      ) : (
        <AuthScreen
          theme={theme}
          onRequestLink={handleRequestLink}
          onCompleteLink={handleCompleteLink}
          externalError={deepLinkError}
        />
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <CourtsideApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
