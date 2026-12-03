import { isLanguage, type Language } from "@clueflower/shared";

/** Choices kept between games, in this browser only. */
const NICKNAME = "clueflower.nickname";
const GAME_LANGUAGE = "clueflower.gameLanguage";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
}

export const savedNickname = (): string => read(NICKNAME) ?? "";
export const saveNickname = (nickname: string): void => write(NICKNAME, nickname);

/** The last game language you picked, else the interface language. */
export function savedGameLanguage(fallback: Language): Language {
  const saved = read(GAME_LANGUAGE);
  return isLanguage(saved) ? saved : fallback;
}
export const saveGameLanguage = (language: Language): void => write(GAME_LANGUAGE, language);
