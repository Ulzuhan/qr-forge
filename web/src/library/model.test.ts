import { describe, expect, it } from "vitest";
import {
  day,
  dateField,
  daysUntil,
  expiry,
  pick,
  start,
  state,
  subset,
  words,
  tagSuggestions,
  type Item,
  type Library,
} from "./model";

const now = new Date(2026, 2, 29, 13, 42).getTime();
function item(n: number, overrides: Partial<Item> = {}): Item {
  return {
    id: "menu-" + n,
    v: "library-" + n,
    revision: "r",
    hasDesign: false,
    title: "Menú " + n,
    description: "Planta de arriba",
    kind: "dynamic",
    printed: "https://qr.invalid/r/menu-" + n,
    url: "https://example.invalid/" + n,
    raw: "",
    campaign: n % 2 ? "Órbita" : "Hotel",
    folder: n % 2 ? "uno" : "",
    tags: ["Café"],
    star: n % 3 === 0,
    scans: n,
    created: now - n * 1000,
    expires: 0,
    paused: false,
    scene: 0,
    ...overrides,
  };
}
const lib: Library = {
  account: "first",
  folders: [
    { id: "uno", label: "Restauración", color: "#00aaaa", revision: "1" },
  ],
  items: Array.from({ length: 1000 }, (_, n) => item(n)),
};

describe("library", () => {
  it("suggests beyond the first page and only completes the last tag", () => {
    const tags = [
      ...Array.from({ length: 120 }, (_, i) => "tag-" + i),
      "Última",
    ];
    expect(tagSuggestions(tags, "tag-0, #ulti")).toEqual([
      { tag: "Última", value: "tag-0, Última" },
    ]);
    expect(tagSuggestions(tags, "tag-0")[0]).toEqual({
      tag: "tag-1",
      value: "tag-0, tag-1",
    });
    expect(tagSuggestions(tags, "tag-0, ")).toHaveLength(8);
    expect(tagSuggestions(tags, tags.slice(0, 12).join(", "))).toEqual([]);
  });
  it("searches the entire account and snapshots only the matching codes and their versions", () => {
    const matches = subset(
      lib,
      {
        ...start,
        page: 2,
        query: "menu restauracion #cafe arriba",
        campaign: "Órbita",
        scope: "fav",
      },
      "es",
      now,
    );
    expect(matches).toHaveLength(167);
    const selection = pick(lib, matches);
    expect(selection.account).toBe("first");
    expect(selection.refs[0]).toEqual({ id: "menu-3", v: "library-3" });
    expect(selection.refs.at(-1)?.id).toBe("menu-999");
    expect(
      subset(
        lib,
        { ...start, query: "https://qr.invalid/r/menu-999" },
        "de",
        now,
      ),
    ).toEqual([lib.items[999]]);
    expect(subset(lib, { ...start, query: "#caf" }, "fr", now)).toHaveLength(0);
    expect(
      subset(lib, { ...start, sort: "alphabet" }, "es", now)[2].title,
    ).toBe("Menú 2");
    expect(subset(lib, { ...start, sort: "popular" }, "en", now)[0].scans).toBe(
      999,
    );
    expect(lib.items[0].scans).toBe(0);
    expect(words("  #Jardín;patio, Patio, ##banco,,, ")).toEqual([
      "Jardín",
      "patio",
      "banco",
    ]);
  });
  it("applies inclusive local dates and distinguishes expiry, pause and static codes", () => {
    const date = dateField(now);
    expect(dateField(expiry(date))).toBe(date);
    expect(daysUntil(expiry(date), now)).toBe(0);
    expect(daysUntil(expiry("2026-03-30"), now)).toBe(1);
    expect(
      daysUntil(
        new Date(2026, 9, 26).getTime(),
        new Date(2026, 9, 24, 23).getTime(),
      ),
    ).toBe(2);
    const q = [
      item(1, { created: expiry(date) }),
      item(2, { created: expiry(date) + 1 }),
    ];
    expect(
      subset(
        { ...lib, items: q },
        { ...start, from: date, until: date },
        "fr",
        now,
      ),
    ).toEqual([q[0]]);
    expect(state(item(0, { paused: true, expires: now }), now)).toBe("expired");
    expect(state(item(0, { paused: true, expires: now + 1 }), now)).toBe(
      "paused",
    );
    expect(state(item(0, { expires: now + 7 * day }), now)).toBe("soon");
    expect(state(item(0, { expires: now + 7 * day + 1 }), now)).toBe("active");
    expect(
      state(item(0, { kind: "wifi", paused: true, expires: now }), now),
    ).toBe("static");
  });
});
