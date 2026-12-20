export type Day = { day: string; count: number };

// La ventana viene del servidor. El reloj del móvil puede estar en otra fecha.
export function fillSeries(daily: Day[], since: string, days: number): Day[] {
  const counts = new Map(daily.map((d) => [d.day, d.count]));
  const start = Date.parse(since);
  return Array.from({ length: days }, (_, n) => {
    const day = new Date(start + n * 86_400_000).toISOString().slice(0, 10);
    return { day, count: counts.get(day) ?? 0 };
  });
}
