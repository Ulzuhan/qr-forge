import type { Qr } from "./api";
import { parseWifiPayload, parseEmailPayload } from "./format";
import { structured, structuredLabel } from "./structured";
import { shortUrl } from "./url";

// The library only searches the SSID or recipient. The full payload belongs
// to the QR renderer and the authenticated owner's explicit detail view.
export function targetOf(qr: Qr) {
  if (qr.type === "dynamic") return qr.destinationUrl ?? "";
  const raw = qr.staticPayload ?? "";
  if (structured(qr.staticKind)) return structuredLabel(qr.staticKind, raw);
  if (qr.staticKind === "wifi") return parseWifiPayload(raw)?.ssid ?? "";
  if (qr.staticKind === "email") return parseEmailPayload(raw)?.to ?? "";
  return raw;
}
export function printedValue(qr: Qr, base: string) {
  return qr.type === "dynamic" ? shortUrl(base, qr.id) : (qr.staticPayload ?? "");
}

export function buildWifiPayload(
  ssid: string,
  password: string,
  encryption: "WPA" | "WEP" | "nopass",
  hidden: boolean
): string {
  const esc = (s: string) =>
    s.replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/"/g, '\\"')
      .replace(/:/g, "\\:");
  let p = `WIFI:T:${encryption};S:${esc(ssid)};`;
  if (password && encryption !== "nopass") p += `P:${esc(password)};`;
  if (hidden) p += "H:true;";
  p += ";";
  return p;
}

export function buildEmailPayload(to: string, subject: string, body: string): string {
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  if (body) params.set("body", body);
  const query = params.toString();
  return `mailto:${to}${query ? "?" + query : ""}`;
}
