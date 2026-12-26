import * as SecureStore from "expo-secure-store";

const SESSION_COOKIE_KEY = "courtside_auth_session_cookie";

export async function loadSessionCookie(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(SESSION_COOKIE_KEY);
  } catch {
    return null;
  }
}

export async function saveSessionCookie(cookie: string | null): Promise<void> {
  try {
    if (cookie) {
      await SecureStore.setItemAsync(SESSION_COOKIE_KEY, cookie);
    } else {
      await SecureStore.deleteItemAsync(SESSION_COOKIE_KEY);
    }
  } catch {
    // SecureStore unavailable in non-native environments; native cookie jar still holds the session.
  }
}

export async function clearSessionCookie(): Promise<void> {
  await saveSessionCookie(null);
}
