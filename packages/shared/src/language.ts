/**
 * Languages. The game language (the words on the board and the language of
 * clues) is chosen per room; the interface language is each player's own.
 */
export type Language = "en" | "fr";

export const LANGUAGES = ["en", "fr"] as const satisfies readonly Language[];

/** Each language's name in that language, for pickers. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: "English", fr: "Français" };

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}
