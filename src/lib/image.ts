/**
 * Compress a photo/logo in the browser so it stays small enough for the JSON
 * upload route and never trips the server's ~900k base64 ceiling.
 */

// Raw upload payload must stay under the server's 900_000-character base64 cap
// (including the short `data:image/...;base64,` prefix).
const MAX_DATA_URL_CHARS = 860_000;
// Guard against accidentally reading huge phone/camera originals into memory.
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () =>
      reject(new Error("Could not read that image. Please try choosing it again."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          "This browser could not open that image. Choose a JPG, PNG or WebP photo (HEIC/HEIF may need a screenshot or export)."
        )
      );
    img.src = src;
  });
}

function drawToCanvas(
  image: HTMLImageElement,
  width: number,
  height: number,
  opaqueBackground: boolean
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare that image for upload.");
  if (opaqueBackground) {
    // JPEG has no alpha: fill white so transparent logos do not turn black.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function encodeAtMost(
  image: HTMLImageElement,
  scaledWidth: number,
  scaledHeight: number,
  mime: "image/jpeg" | "image/png",
  startQuality: number
): string | null {
  const opaque = mime === "image/jpeg";
  let width = Math.max(1, scaledWidth);
  let height = Math.max(1, scaledHeight);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const canvas = drawToCanvas(image, width, height, opaque);
    if (mime === "image/png") {
      try {
        const png = canvas.toDataURL("image/png");
        if (png.length <= MAX_DATA_URL_CHARS) return png;
      } catch {
        /* fall through to JPEG below */
      }
    } else {
      for (let q = startQuality; q >= 0.42; q -= 0.1) {
        try {
          const jpeg = canvas.toDataURL("image/jpeg", q);
          if (jpeg.length <= MAX_DATA_URL_CHARS) return jpeg;
        } catch {
          break;
        }
      }
    }
    width = Math.max(1, Math.round(width * 0.8));
    height = Math.max(1, Math.round(height * 0.8));
  }
  return null;
}

export async function compressImage(
  file: File,
  max = 900,
  quality = 0.72
): Promise<string> {
  if (!file || file.size === 0) {
    throw new Error("Choose an image file to upload.");
  }
  const looksLikeImage =
    /^image\//i.test(file.type || "") ||
    /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || "");
  if (!looksLikeImage) {
    throw new Error("Choose an image file (JPG, PNG or WebP).");
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error("That image is too large (max 25 MB). Choose a smaller photo.");
  }

  const dataUrl = await readAsDataUrl(file);
  const image = await loadImage(dataUrl);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (!sourceWidth || !sourceHeight) {
    throw new Error("Could not read the image dimensions. Try a different photo.");
  }

  const scale = Math.min(1, max / Math.max(sourceWidth, sourceHeight));
  const scaledWidth = Math.max(1, Math.round(sourceWidth * scale));
  const scaledHeight = Math.max(1, Math.round(sourceHeight * scale));

  // Keep transparency for PNG/WebP/GIF logos when the PNG still fits; otherwise
  // fall back to a white-backed JPEG that is guaranteed under the payload cap.
  const sourceType = (file.type || "").toLowerCase();
  const keepAlpha =
    sourceType === "image/png" ||
    sourceType === "image/webp" ||
    sourceType === "image/gif" ||
    /\.(png|webp|gif)$/i.test(file.name || "");
  if (keepAlpha) {
    const png = encodeAtMost(image, scaledWidth, scaledHeight, "image/png", quality);
    if (png) return png;
  }

  const jpeg = encodeAtMost(image, scaledWidth, scaledHeight, "image/jpeg", quality);
  if (jpeg) return jpeg;
  throw new Error("Could not compress that image. Try a smaller or simpler photo.");
}
