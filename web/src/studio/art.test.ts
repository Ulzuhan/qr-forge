import { describe, expect, it } from "vitest";
import { classic, defaults, draw, presets } from "./art";
import { translator } from "./i18n";

const raw = "https://example.org/r/oliva";

describe("QR design studio", () => {
  it("keeps the four-module quiet zone and square classic export", () => {
    const art = draw({ ...defaults(0), ...classic }, raw, 512)!;
    expect(art.height).toBe(512);
    expect(art.ratio).toBe(21);
    expect(art.svg).toContain(`viewBox="0 0 ${art.modules + 8} ${art.modules + 8}"`);
    expect(art.svg).toContain('<rect x="4" y="4" width="7" height="7"');
    expect(art.svg).not.toContain("<text");
  });
  it("checks both gradient stops and flags oversized logos", () => {
    const d = { ...defaults(1), b: "#ffffff", area: 21 };
    const art = draw(d, raw)!;
    expect(art.large).toBe(true);
    expect(art.ratio).toBe(1);
    expect(draw({ ...d, gradient: false }, raw)!.ratio).toBeGreaterThan(4.5);
  });
  it("escapes printed captions and never prints the raw payload as text", () => {
    const art = draw(defaults(0, 'A & B <path>'), raw)!;
    expect(art.svg).toContain("A &amp; B &lt;PATH&gt;");
    expect(art.svg).not.toContain(raw);
    expect(art.height).toBe(Math.round(art.width * 1.18));
  });
  it("rejects missing or oversized payloads", () => {
    expect(draw(defaults(0), "")).toBeNull();
    expect(draw(defaults(1), "a".repeat(5000))).toBeNull();
  });
  it.each(["es", "en", "fr", "de"])("offers printable captions in %s", lang => {
    const t = translator(lang);
    for (const [, , caption] of presets) {
      expect(t(caption)).not.toBe(caption);
      expect(t(caption)).not.toBe(t("save"));
    }
  });
});
