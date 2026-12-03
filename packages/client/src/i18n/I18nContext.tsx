import { isLanguage, type Language, type Problem, problemText } from "@clueflower/shared";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { MESSAGES, type Messages } from "./messages.js";

const STORAGE_KEY = "clueflower.uiLanguage";

/** The saved choice, else the browser's language, else English. */
function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // Storage blocked: fall through.
  }
  return navigator.languages.some((l) => l.toLowerCase().startsWith("fr")) ? "fr" : "en";
}

interface I18n {
  /** Interface language: this player's choice, independent of the game's words. */
  lang: Language;
  setLang: (lang: Language) => void;
  t: Messages;
  /** A server or connection problem, in the interface language. */
  describe: (problem: Problem) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(initialLanguage);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not saved; the choice still applies until the page is closed.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<I18n>(
    () => ({ lang, setLang, t: MESSAGES[lang], describe: (p) => problemText(p, lang) }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const i18n = useContext(I18nContext);
  if (!i18n) throw new Error("useI18n must be used inside <I18nProvider>.");
  return i18n;
}
