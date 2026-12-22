import { afterEach, describe, expect, it, vi } from "vitest";
import { batch, readLibrary } from "./api";
import { start, subset } from "./model";

afterEach(() => vi.unstubAllGlobals());
const refs = Array.from({ length: 2001 }, (_, n) => ({
  id: "q" + n,
  v: "v" + n,
}));
const target = { account: "user", refs };

describe("library API", () => {
  it("never replays a write or marks an interrupted chunk as successful", async () => {
    const post = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          results: refs.slice(0, 1000).map(({ id }) => ({ id, result: "ok" })),
        }),
      )
      .mockRejectedValueOnce(new Error("offline"));
    vi.stubGlobal("fetch", post);
    const rows = await batch(target, { op: "pause" }, true);
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0][1].headers["X-QR-Owner"]).toBe("user");
    expect(JSON.parse(post.mock.calls[1][1].body).items).toHaveLength(1000);
    expect(rows).toHaveLength(2001);
    expect(rows[999]).toEqual({ id: "q999", result: "ok" });
    expect(rows[1000]).toEqual({ id: "q1000", result: "unknown" });
    expect(rows[1999].result).toBe("unknown");
    expect(rows[2000].result).toBe("pending");
  });
  it("refuses an incomplete or reordered preview before applying", async () => {
    const post = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ results: [] }))
      .mockResolvedValueOnce(
        Response.json({
          results: [
            { id: "q1", result: "ok" },
            { id: "q0", result: "ok" },
          ],
        }),
      );
    vi.stubGlobal("fetch", post);
    const sel = { ...target, refs: refs.slice(0, 2) };
    for (let i = 0; i < 2; i++)
      await expect(batch(sel, { op: "assign", val: "" })).rejects.toThrow(
        "Incomplete response",
      );
    expect(JSON.parse(post.mock.calls[0][1].body)).toEqual({
      op: "assign",
      value: "",
      apply: false,
      items: [
        { id: "q0", revision: "v0" },
        { id: "q1", revision: "v1" },
      ],
    });
  });
  it("keeps credentials and email bodies out of the search index", async () => {
    const entry = {
      type: "static",
      title: "Lobby",
      hasDesign: false,
      createdAt: "2026-01-01T12:00:00Z",
      library: { folderId: "", tags: [], revision: "lib" },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        Response.json({
          owner: "user",
          folders: [],
          qrs: [
            {
              ...entry,
              id: "net",
              staticKind: "wifi",
              staticPayload: "WIFI:T:WPA;S:Hotel;P:private123;;",
            },
            {
              ...entry,
              id: "mail",
              staticKind: "email",
              staticPayload: "mailto:lobby@example.invalid?body=private123",
            },
          ],
        }),
      ),
    );
    const lib = await readLibrary("https://qr.invalid");
    expect(lib.items[0].printed).toContain("private123");
    expect(subset(lib, { ...start, query: "private123" }, "es")).toEqual([]);
    expect(
      subset(lib, { ...start, query: "Hotel", kind: "static" }, "de"),
    ).toEqual([lib.items[0]]);
    expect(
      subset(
        lib,
        { ...start, query: "lobby@example.invalid", kind: "email" },
        "en",
      ),
    ).toEqual([lib.items[1]]);
  });
});
