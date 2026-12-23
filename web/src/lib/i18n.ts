import { useNavigation } from "../suite/ToolHeader";
import en from "../locales/en.json";
import es from "../locales/es.json";
import fr from "../locales/fr.json";
import de from "../locales/de.json";

export type Key = keyof typeof en;
const messages = { en, es, fr, de } satisfies Record<ReturnType<typeof useNavigation>["lang"], typeof en>;

export function useText() {
  const { lang } = useNavigation();
  function t(key: Key, value?: string | number) {
    const label = messages[lang][key];
    return value === undefined ? label : label.replace("{x}", () => String(value));
  }
  return { lang, t };
}

// Translate known API errors without reflecting arbitrary server text.
export function errorKey(reason: unknown): Key {
  const msg = reason instanceof Error ? reason.message : "";
  if (/URL/i.test(msg)) return "invalidUrl";
  if (msg === "Custom slug already taken") return "slugError";
  if (msg === "Invalid custom slug") return "invalidSlug";
  if (msg === "Account changed") return "ownerChanged";
  if (msg === "Not authenticated") return "session";
  if (msg === "QR quota reached") return "quota";
  if (msg === "QR changed") return "conflict";
  if (msg === "QR not found") return "missing";
  if (msg.startsWith("Too many attempts")) return "rate";
  if (/Invalid|required|too (large|long)/i.test(msg)) return "invalid";
  return "failure";
}
