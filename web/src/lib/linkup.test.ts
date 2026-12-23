import { describe, expect, it } from "vitest";
import { shortLink, manageURL } from "./linkup";

describe("LinkUp handoff", () => {
  const origin = "https://link.example";
  it("edits through the library without following the short URL", () => {
    for (const slug of ["ab", "-ABC_dEF", "a".repeat(64)]) {
      const item = shortLink(origin + "/" + slug, origin);
      expect(item).toEqual({ origin, slug });
      expect(manageURL(item!, "de", "system")).toBe(origin + "/?q=" + slug + "&edit=" + slug + "&lang=de&theme=system");
    }
  });
  it("only recognizes an exact short link on the operator's origin", () => {
    for (const suffix of ["", "/", "/a", "/x/y", "/ab/", "/ab#x", "/ab?url=x", "/ab?","/ab#","/ab\n",
      "/.//ab", "/../ab", "/%2e/ab", "/%61b", "/a b", "/ab@a", ".evil.test/x", "@evil.test/ab",
      "/" + "a".repeat(65)]) expect(shortLink(origin + suffix, origin)).toBeNull();
    for (const bad of ["", "http://example", "file://example", "https://fake@link.example", origin + "/api"])
      expect(shortLink(bad + "/ab", bad)).toBeNull();
    expect(shortLink("http://127.0.0.1:8000/ab", "http://127.0.0.1:8000")?.slug).toBe("ab");
  });
});
