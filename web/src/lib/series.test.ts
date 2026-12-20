import { expect, it } from "vitest";
import { fillSeries } from "./series";

it("uses the server's exact 30 UTC dates and includes days with no visits", () => {
  const days = fillSeries(
    [
      { day: "2028-02-28", count: 8 },
      { day: "2028-02-29", count: 2 },
      { day: "2028-03-29", count: 3 },
      { day: "2028-03-30", count: 9 },
    ],
    "2028-02-29T00:00:00Z",
    30,
  );
  expect(days).toHaveLength(30);
  expect(days[0]).toEqual({ day: "2028-02-29", count: 2 });
  expect(days[1]).toEqual({ day: "2028-03-01", count: 0 });
  expect(days[29]).toEqual({ day: "2028-03-29", count: 3 });
  expect(days.reduce((n, d) => n + d.count, 0)).toBe(5);
});

it("keeps the same window across New Year even without scans", () => {
  expect(fillSeries([], "2026-12-31T00:00:00Z", 2)).toEqual([
    { day: "2026-12-31", count: 0 },
    { day: "2027-01-01", count: 0 },
  ]);
});
