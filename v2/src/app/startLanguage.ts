import { isLang, type Lang } from "../rules/i18n/i18n";

/**
 * The language to start in: the start option when there is one, else the saved
 * language, else Swedish. A saved language the game does not have, or an empty
 * one, counts as none.
 */
export function startLanguage(option: Lang | undefined, saved: string): Lang {
  return option ?? (isLang(saved) ? saved : "sv");
}
