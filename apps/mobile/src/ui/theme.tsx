import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Platform, StyleSheet, useColorScheme } from "react-native";
import { resolveTheme, type ColorTokens, type ThemeMode } from "@shellty/ui";

export type ThemePreference = "system" | ThemeMode;

const preferenceKey = "shellty.appearance";
const preferences = new Set<string>([
  "system",
  "light",
  "dark",
  "highContrast",
]);

const ThemeContext = createContext<{
  colors: ColorTokens;
  mode: ThemeMode;
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => void;
}>({
  colors: resolveTheme("light"),
  mode: "light",
  preference: "system",
  setPreference: () => undefined,
});

async function readPreference(): Promise<ThemePreference> {
  const saved =
    Platform.OS === "web"
      ? globalThis.localStorage?.getItem(preferenceKey)
      : await (await import("expo-secure-store")).getItemAsync(preferenceKey);
  return saved && preferences.has(saved)
    ? (saved as ThemePreference)
    : "system";
}

async function savePreference(next: ThemePreference): Promise<void> {
  if (Platform.OS === "web") {
    globalThis.localStorage?.setItem(preferenceKey, next);
  } else {
    const SecureStore = await import("expo-secure-store");
    await SecureStore.setItemAsync(preferenceKey, next);
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>("system");
  const [ready, setReady] = useState(false);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    void readPreference()
      .then((saved) => {
        if (active) setPreference(saved);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const mode =
    preference === "system"
      ? system === "dark"
        ? "dark"
        : "light"
      : preference;
  if (!ready) return null;
  return (
    <ThemeContext.Provider
      value={{
        mode,
        colors: resolveTheme(mode),
        preference,
        setPreference: (next) => {
          setPreference(next);
          writes.current = writes.current
            .then(() => savePreference(next))
            .catch(() => undefined);
        },
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);

export function createThemedStyles<
  Styles extends StyleSheet.NamedStyles<Styles>,
>(create: (colors: ColorTokens) => Styles) {
  const cache = new WeakMap<ColorTokens, Styles>();
  return function useThemedStyles() {
    const { colors } = useTheme();
    const cached = cache.get(colors);
    if (cached) return cached;
    const styles = StyleSheet.create(create(colors));
    cache.set(colors, styles);
    return styles;
  };
}
