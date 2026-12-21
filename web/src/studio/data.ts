import type { Qr } from "../lib/api";
import type { Style } from "./art";

export interface RecordDesign {
  qr: Qr;
  style: Style | null;
  revision: string;
}
export async function getDesign(
  id: string,
  signal?: AbortSignal,
): Promise<RecordDesign> {
  const res = await fetch("/api/qr/" + encodeURIComponent(id) + "/design", {
    signal,
    cache: "no-store",
  });
  if (!res.ok) throw new Error("load");
  return res.json();
}
export async function putDesign(
  record: RecordDesign,
  style: Style | null,
): Promise<RecordDesign> {
  const res = await fetch(
    "/api/qr/" + encodeURIComponent(record.qr.id) + "/design",
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "If-Match": JSON.stringify(record.revision),
      },
      body: JSON.stringify(style ? { style } : { reset: true }),
    },
  );
  if (!res.ok) throw new Error(res.status === 412 ? "conflict" : "error");
  return res.json();
}
