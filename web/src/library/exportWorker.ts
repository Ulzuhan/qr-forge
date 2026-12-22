import { draw, type Art } from "../studio/art";
import jsQR from "jsqr";
import BinaryBitmap from "@zxing/library/esm/core/BinaryBitmap";
import HybridBinarizer from "@zxing/library/esm/core/common/HybridBinarizer";
import QRCodeReader from "@zxing/library/esm/core/qrcode/QRCodeReader";
import RGBLuminanceSource from "@zxing/library/esm/core/RGBLuminanceSource";
import { printed, design } from "./qr";
import { Zip, ZipDeflate, strToU8, type ZipInputFile } from "fflate";
import type { Item } from "./model";

// Keep compressed entries, not every SVG and uploaded logo. Repack with a
// narrower allow-list if the server detects changes during export.
const files = new Map<
  string,
  { info: ZipInputFile; chunks: Uint8Array<ArrayBuffer>[] }
>();
// Render the actual SVG in the browser, including captions and image logos.
// Only one raster request is in flight. Both readers run off the UI thread.
let receive: ((data: ImageData | null) => void) | undefined;
async function readable({ url, width, height }: Art, expected: string) {
  const image = await new Promise<ImageData | null>((resolve) => {
    receive = resolve;
    self.postMessage({ raster: { url, width, height } });
  });
  if (!image) return false;
  const light = new Uint8ClampedArray(width * height);
  const raw = image.data;
  for (let i = 0; i < light.length; i++)
    light[i] = (raw[i * 4] + 2 * raw[i * 4 + 1] + raw[i * 4 + 2]) / 4;
  try {
    const bitmap = new BinaryBitmap(
      new HybridBinarizer(new RGBLuminanceSource(light, width, height)),
    );
    if (new QRCodeReader().decode(bitmap).getText() !== expected) return false;
    return (
      jsQR(raw, width, height, { inversionAttempts: "dontInvert" })?.data ===
      expected
    );
  } catch {
    return false;
  }
}

async function add(q: Item) {
  if (q.hasDesign && !q.style) return false;
  const raw = printed(q);
  const style = design(q);
  let art = draw(style, raw, 1024);
  if (!art || art.ratio < 4.5 || art.large || art.width / (art.modules + 8) < 3)
    return false;
  // QR permits eight data masks. Keep the default when readable, otherwise
  // try another standard mask without changing the payload or saved artwork.
  const initial = art.mask;
  if (!(await readable(art, raw))) {
    art = null;
    for (const mask of [0, 1, 2, 3, 4, 5, 6, 7] as const) {
      if (mask === initial) continue;
      const candidate = draw(style, raw, 1024, mask);
      if (candidate && (await readable(candidate, raw))) {
        art = candidate;
        break;
      }
    }
  }
  if (!art) return false;
  const file = new ZipDeflate("qr-" + q.id + ".svg", { level: 1 });
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  file.ondata = (err, chunk) => {
    if (err) throw err;
    chunks.push(chunk);
  };
  file.push(strToU8(art.svg), true);
  const { crc, size, compression, filename, flag } = file;
  files.set(q.id, { info: { crc, size, compression, filename, flag }, chunks });
  return true;
}
self.onmessage = async ({
  data,
}: MessageEvent<{
  items?: Item[];
  allow?: string[];
  pixels?: ImageData | null;
}>) => {
  if ("pixels" in data) {
    receive?.(data.pixels ?? null);
    receive = undefined;
    return;
  }
  try {
    if (data.items) {
      const failed: string[] = [];
      for (const [index, q] of data.items.entries()) {
        if (!(await add(q))) failed.push(q.id);
        self.postMessage({ progress: index + 1 });
      }
      self.postMessage({ failed });
      return;
    }
    if (!data.allow) return;
    const parts: BlobPart[] = [];
    const zip = new Zip((err, data, final) => {
      if (err) throw err;
      parts.push(data as Uint8Array<ArrayBuffer>);
      if (final)
        self.postMessage({
          file: new Blob(parts, { type: "application/zip" }),
        });
    });
    const names = new Set<string>();
    for (const id of data.allow) {
      const entry = files.get(id);
      if (!entry) throw Error("Missing entry");
      const info = { ...entry.info };
      let suffix = 1;
      while (names.has(info.filename.toLowerCase()))
        info.filename = "qr-" + id + "." + ++suffix + ".svg";
      names.add(info.filename.toLowerCase());
      zip.add(info);
      entry.chunks.forEach((part, i) =>
        info.ondata!(null, part, i === entry.chunks.length - 1),
      );
    }
    zip.end();
  } catch {
    self.postMessage({ error: true });
  }
};
