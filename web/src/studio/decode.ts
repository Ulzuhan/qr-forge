import jsQR from "jsqr";
self.onmessage = ({ data }: MessageEvent<ImageData>) => {
  const decoded = jsQR(data.data, data.width, data.height, {
    inversionAttempts: "dontInvert",
  });
  self.postMessage(decoded?.data ?? null);
};
