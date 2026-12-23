/** Lo que el navegador necesita de la API, con los tipos que devuelve Go. */
export type StaticKind = "url" | "wifi" | "email" | "text" | "contact" | "event" | "location";

export type Qr = {
  id: string;
  revision?: string;
  hasDesign?: boolean;
  type: "dynamic" | "static";
  title: string;
  description: string | null;
  destinationUrl: string | null;
  staticPayload: string | null;
  staticKind: StaticKind | null;
  campaign: string | null;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type QrConCuenta = Qr & { scanCount: number };

export type Estadisticas = {
  qr: Qr;
  total: number;
  daily: { day: string; count: number }[];
  countries: { country: string; count: number }[];
  countryCount: number;
  recent: { id: number; country: string | null; userAgent: string | null; scannedAt: string }[];
  /** El periodo de la serie lo fija el servidor: aquí no se recorta otra vez. */
  dailySince: string;
  dailyDays: number;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function pedir<T>(ruta: string, opciones?: RequestInit): Promise<T> {
  const res = await fetch(ruta, {
    ...opciones,
    headers: { ...(opciones?.body ? { "Content-Type": "application/json" } : {}), ...opciones?.headers },
  });
  if (!res.ok) {
    let mensaje = `HTTP ${res.status}`;
    try {
      const cuerpo = await res.json();
      if (cuerpo?.error) mensaje = cuerpo.error;
    } catch {
      /* la respuesta no era JSON */
    }
    throw new ApiError(mensaje, res.status);
  }
  return res.json() as Promise<T>;
}

export const listarQrs = () => pedir<{ qrs: QrConCuenta[] }>("/api/qr").then((r) => r.qrs);
export const verEstadisticas = (id: string) => pedir<Estadisticas>(`/api/qr/${encodeURIComponent(id)}/stats`);
export const verQr = (id: string) => pedir<{ qr: Qr }>(`/api/qr/${encodeURIComponent(id)}`).then((r) => r.qr);
export type FolderOptions = {
  owner: string;
  folders: { id: string; label: string }[];
  library: { revision: string; folderId: string; tags: string[] } | null;
};
export const folderOptions = (id: string, signal: AbortSignal, owner?: string) =>
  pedir<FolderOptions>("/api/library/folders" + (id ? "?qr=" + encodeURIComponent(id) : ""), {
    signal, headers: owner ? { "X-QR-Owner": owner } : {},
  });

export const crearQr = (datos: unknown, owner?: string) =>
  pedir<{ id: string }>("/api/qr", {
    method: "POST",
    headers: owner ? { "X-QR-Owner": owner } : {},
    body: JSON.stringify(datos),
  });
// Las respuestas anteriores a esta versión no incluían revisión.
function ifCurrent(qr: Qr): HeadersInit {
  return qr.revision ? { "If-Match": `"${qr.revision}"` } : {};
}

export const editarQr = (qr: Qr, datos: unknown) =>
  pedir<{ ok: true; revision?: string }>(`/api/qr/${encodeURIComponent(qr.id)}`, {
    method: "PATCH",
    headers: ifCurrent(qr),
    body: JSON.stringify(datos),
  });
export const borrarQr = (qr: Qr) =>
  pedir<{ ok: true }>(`/api/qr/${encodeURIComponent(qr.id)}`, { method: "DELETE", headers: ifCurrent(qr) });

/** Lo que Go dejó en el nodo raíz: sesión, configuración e intención. */
export function contexto() {
  const raiz = document.getElementById("app");
  const d = raiz?.dataset ?? ({} as DOMStringMap);
  return {
    pagina: d.page ?? "landing",
    email: d.email ?? "",
    qrId: d.qrId ?? "",
    reportOwner: d.reportOwner ?? "",
    linkUpUrl: d.linkupUrl ?? "",
    cuentaUrl: d.accountUrl ?? null,
    sessionUrl: d.sessionUrl ?? null,
    publicUrl: d.publicUrl ?? window.location.origin,
    enlacesPie: d.footerLinks === "on",
    intencion: d.intentUrl
      ? { url: d.intentUrl, title: d.intentTitle ?? "", from: (d.intentFrom as "linkup") ?? null }
      : null,
  };
}
