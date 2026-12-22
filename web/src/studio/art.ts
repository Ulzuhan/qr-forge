import QRCode from "qrcode";
export type Style = {
  version: number;
  preset: number;
  a: string;
  b: string;
  gradient: boolean;
  bg: string;
  area: number;
  dots: string;
  corners: string;
  frame: string;
  logo: string;
  image: string;
  cta: string;
};
export type Art = NonNullable<ReturnType<typeof draw>>;

export const presets = [
  ["name", "menu", "food", "#113F33", "#258164", "soft", "soft", "band"],
  ["event", "music", "admit", "#452077", "#8F39AB", "round", "soft", "outline"],
  ["hotel", "wifi", "connect", "#143E72", "#147299", "square", "soft", "band"],
  ["store", "shop", "promo", "#922E19", "#BE4E24", "soft", "square", "outline"],
  ["biz", "card", "vcard", "#172238", "#384865", "square", "square", "none"],
];
export function defaults(i: number, cta = ""): Style {
  const [, , , a, b, dots, corners, frame] = presets[i];
  return {
    a,
    b,
    gradient: i !== 4,
    dots,
    corners,
    frame,
    bg: "#ffffff",
    logo: "brand",
    area: 17,
    version: 1,
    preset: i,
    cta,
    image: "",
  };
}
export const classic = {
  a: "#000000",
  gradient: false,
  bg: "#ffffff",
  dots: "square",
  corners: "square",
  logo: "none",
  frame: "none",
};
const logos = [
  '<path fill="white" d="M49 77Q50 55 74 31Q59 48 54 62C83 59 78 30 83 21C54 24 44 38 48 56L44 65C42 56 35 47 27 42Q41 51 42 58Q48 38 17 32C21 40 14 60 40 63L43 77Z"/>',
  '<path d="M20 52H34L42 28L53 72L63 39L69 52H80" stroke="white" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round"/>',
  '<path d="M18 40Q50 13 82 40M29 53Q50 35 71 53M41 65Q50 57 59 65M50 75h.2" stroke="white" stroke-width="7" fill="none" stroke-linecap="round"/>',
  '<path stroke="white" stroke-width="7" fill="none" stroke-linecap="round" d="M32 70L68 30M34 28a8 8 0 1 1 -.1 0M66 57a8 8 0 1 1 -.1 0"/>',
  '<path fill="white" d="M27 25H77L68 36H40V46H64L55 57H40V76H27Z"/>',
];
const esc = (v: string) =>
  v.replace(
    /[<>&"']/g,
    (s) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[s]!,
  );
function lum(hex: string) {
  const rgb = hex
    .match(/\w\w/g)!
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
export function draw(d: Style, raw: string, width = 1024, maskPattern?: QRCode.QRCodeMaskPattern) {
  const i = d.preset,
    caption = d.cta;
  if (!raw) return null;
  const level = d.logo === "none" ? "M" : "H";
  let code;
  try {
    code = QRCode.create(raw, { errorCorrectionLevel: level, maskPattern });
    // Give a centered logo sufficient space on short payloads.
    if (d.logo !== "none" && code.version < 4)
      code = QRCode.create(raw, { version: 4, errorCorrectionLevel: "H", maskPattern });
  } catch {
    return null;
  }
  const { size: n, data } = code.modules;
  const padding = d.frame === "outline" ? 0.65 : 0,
    w = n + 8 + 2 * padding,
    band = d.frame === "band",
    frame = d.frame !== "none",
    size = frame ? Math.round(width * 1.18) : width,
    h = (size * w) / width;
  const bg = d.bg,
    fg = d.a,
    end = d.gradient ? d.b : d.a;
  const ratio = (lum(bg) + 0.05) / (Math.max(lum(fg), lum(end)) + 0.05);
  let modules = "";
  function cell(x: number, y: number, s: number, r: number, ink = "") {
    return `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" ${ink ? `fill="${ink}"` : ""}/>`;
  }
  const eyes = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (
        !data[y * n + x] ||
        eyes.some(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7)
      )
        continue;
      modules +=
        d.dots === "round"
          ? `<circle cx="${x + 4.5}" cy="${y + 4.5}" r=".50"/>`
          : d.dots === "soft"
            ? cell(x + 4.03, y + 4.03, 0.94, 0.24)
            : `<path d="M${x + 4} ${y + 4}h1v1h-1z"/>`;
    }
  const radius = d.corners === "soft" ? 1.7 : d.corners === "round" ? 3.5 : 0;
  for (const [x, y] of eyes)
    modules +=
      cell(x + 4, y + 4, 7, radius) +
      cell(x + 5, y + 5, 5, radius * 0.7, bg) +
      cell(x + 6, y + 6, 3, radius * 0.45);
  if (d.logo !== "none") {
    const m = (d.area * n) / 100,
      z = (n + 8 - m) / 2;
    modules += cell(z - 0.72, z - 0.72, m + 1.44, m * 0.31, bg);
    modules +=
      d.logo === "image" && d.image
        ? `<image href="${esc(d.image)}" x="${z}" y="${z}" width="${m}" height="${m}"/>`
        : `<svg x="${z}" y="${z}" width="${m}" height="${m}" viewBox="0 0 100 100">${cell(0, 0, 100, 25, fg)}${logos[i]}</svg>`;
  }
  let footer = "";
  if (frame) {
    const text = caption.toUpperCase().trim();
    const fs = Math.min(
      w * 0.054,
      (w * 1.26) / Math.max(1, Array.from(text).length),
    );
    footer = `<rect x="0" y="${w}" width="${w}" height="${h - w}" fill="${band ? fg : bg}"/><text x="${w / 2}" y="${w + (h - w) / 2 + fs * 0.34}" font-family="Arial, sans-serif" font-size="${fs}" font-weight="bold" letter-spacing="${fs * 0.105}" text-anchor="middle" fill="${band ? bg : fg}">${esc(text)}</text>`;
    if (!band)
      footer += `<rect x=".12" y=".12" width="${w - 0.24}" height="${h - 0.24}" rx="${w * 0.053}" fill="none" stroke="${fg}" stroke-width=".24" stroke-opacity=".35"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${size}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="4" x2="${n + 4}" y1="4" y2="${n + 4}"><stop stop-color="${fg}"/><stop offset="1" stop-color="${end}"/></linearGradient><clipPath id="sheet"><rect width="${w}" height="${h}" rx="${frame ? w * 0.055 : 0}"/></clipPath></defs><g clip-path="url(#sheet)"><rect fill="${bg}" width="${w}" height="${h}"/><g transform="translate(${padding} ${padding})" fill="url(#fade)" shape-rendering="${d.dots === "square" && d.corners === "square" ? "crispEdges" : "geometricPrecision"}">${modules}</g>${footer}</g></svg>`;
  return {
    svg,
    url: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
    width,
    height: size,
    ratio,
    modules: n,
    mask: code.maskPattern,
    large: d.logo !== "none" && d.area > 20,
  };
}
export async function raster(art: Pick<Art, "url" | "width" | "height">) {
  const img = new Image();
  img.src = art.url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = art.width;
  c.height = art.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0);
  return c;
}
export async function scan(
  art: Art | null,
  value: string,
  signal?: AbortSignal,
) {
  if (!art) return { issue: "empty" };
  if (art.width / (art.modules + 8) < 3) return { issue: "dense" };
  const c = await raster(art);
  const pixels = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  const match = await new Promise<boolean>((resolve, reject) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const worker = new Worker(new URL("./decode.ts", import.meta.url), {
      type: "module",
    });
    const stop = () => {
      worker.terminate();
      signal?.removeEventListener("abort", cancel);
    };
    const cancel = () => {
      stop();
      resolve(false);
    };
    signal?.addEventListener("abort", cancel, { once: true });
    worker.onmessage = (e) => {
      stop();
      resolve(e.data === value);
    };
    worker.onerror = () => {
      stop();
      reject(new Error("QR decode failed"));
    };
    worker.postMessage(pixels, [pixels.data.buffer]);
  });
  return {
    match,
    issue:
      art.ratio < 4.5 ? "pale" : art.large ? "large" : !match ? "bad" : null,
  };
}
export async function download(art: Art, fmt: string, name: string) {
  let blob: Blob;
  if (fmt === "SVG") blob = new Blob([art.svg], { type: "image/svg+xml" });
  else {
    const canvas = await raster(art);
    blob = await new Promise<Blob>((res, reject) =>
      canvas.toBlob(
        (v) => (v ? res(v) : reject(new Error("PNG"))),
        "image/png",
      ),
    );
    if (fmt === "PDF") {
      const { PDFDocument } = await import("pdf-lib");
      const pdf = await PDFDocument.create();
      const width = (art.width * 72) / 300,
        height = (art.height * 72) / 300;
      const page = pdf.addPage([width, height]);
      page.drawImage(await pdf.embedPng(await blob.arrayBuffer()), {
        x: 0,
        y: 0,
        width,
        height,
      });
      blob = new Blob([new Uint8Array(await pdf.save())], {
        type: "application/pdf",
      });
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download =
    name.replace(/[^\p{Letter}\d_-]/gu, "-") + "." + fmt.toLowerCase();
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function loadLogo(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 3000000)
    throw Error();
  const image = await createImageBitmap(file, { resizeWidth: 320 });
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const scale = 160 / Math.max(image.width, image.height),
    w = image.width * scale,
    h = image.height * scale;
  c.getContext("2d")!.drawImage(image, (160 - w) / 2, (160 - h) / 2, w, h);
  image.close();
  return c.toDataURL();
}
