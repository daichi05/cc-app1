import { findPaperBox, splitTall, stretchLevels, toGray, type Box } from "./receiptImage";

const MAX_DIMENSION = 900;
const JPEG_QUALITY = 0.7;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("failed to load image"));
    image.src = src;
  });
}

/**
 * Downscales the receipt photo before it goes into localStorage, since a
 * few full-resolution photos would otherwise blow the ~5-10MB quota.
 */
export async function fileToCompressedDataUrl(
  file: File,
  maxDimension: number = MAX_DIMENSION,
  quality: number = JPEG_QUALITY
): Promise<string> {
  const dataUrl = await readAsDataUrl(file);
  const image = await loadImage(dataUrl);

  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);

  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;

  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

/** レシートの文字を読むために送る写真。保存用より大きめにして、細かい文字がつぶれないようにする。 */
export function fileToReadableReceipt(file: File): Promise<string> {
  return fileToCompressedDataUrl(file, 1600, 0.8);
}

export type ReceiptImages = {
  /** レシート全体(紙の部分を切り抜き、白黒にして文字を濃くしたもの) */
  image: string;
  /** 縦に長いレシートを上から順に分けて拡大したもの(重なりあり)。短いレシートでは空 */
  parts: string[];
};

// 送れる大きさの上限(サーバーの受け取れる量 4.5MB より少なめにする)
const SEND_BUDGET_CHARS = 3_800_000;

function renderGray(
  image: HTMLImageElement,
  box: Box,
  maxWidth: number,
  maxHeight: number,
  levels: { low: number; high: number } | null,
  quality: number
): { dataUrl: string; levels: { low: number; high: number } } | null {
  const scale = Math.min(1, maxWidth / box.width, maxHeight / box.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(box.width * scale));
  canvas.height = Math.max(1, Math.round(box.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(image, box.x, box.y, box.width, box.height, 0, 0, canvas.width, canvas.height);

  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const count = canvas.width * canvas.height;
  const gray = toGray(data.data, count);
  const lv = levels ?? stretchLevels(gray);
  const range = lv.high - lv.low;
  const px = data.data;
  for (let i = 0; i < count; i++) {
    const v = Math.max(0, Math.min(255, Math.round(((gray[i] - lv.low) * 255) / range)));
    const o = i * 4;
    px[o] = v;
    px[o + 1] = v;
    px[o + 2] = v;
  }
  ctx.putImageData(data, 0, 0);
  return { dataUrl: canvas.toDataURL("image/jpeg", quality), levels: lv };
}

/** 写真の中のレシートの紙の範囲を探す(見つからなければ写真全体)。 */
function locatePaper(image: HTMLImageElement): Box {
  const full: Box = { x: 0, y: 0, width: image.width, height: image.height };
  const scale = Math.min(1, 400 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return full;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const box = findPaperBox(toGray(data.data, canvas.width * canvas.height), canvas.width, canvas.height);
  if (!box) return full;
  const back = 1 / scale;
  const x = Math.max(0, Math.floor(box.x * back));
  const y = Math.max(0, Math.floor(box.y * back));
  return {
    x,
    y,
    width: Math.min(image.width - x, Math.ceil(box.width * back)),
    height: Math.min(image.height - y, Math.ceil(box.height * back)),
  };
}

/**
 * レシートを読み取りに送る写真を作る。紙の部分だけを切り抜き、白黒にして薄い文字を濃くし、
 * 縦に長いレシートは上から分けて拡大した写真も付ける(細かい数字の読み違いを減らすため)。
 * うまくいかないときは、これまでと同じ写真1枚にする。
 */
export async function prepareReceiptForReading(file: File): Promise<ReceiptImages> {
  try {
    const image = await loadImage(await readAsDataUrl(file));
    const paper = locatePaper(image);

    for (const [quality, partWidth] of [
      [0.85, 1400],
      [0.75, 1100],
    ] as const) {
      const whole = renderGray(image, paper, 1600, 2000, null, quality);
      if (!whole) break;
      const parts: string[] = [];
      for (const box of splitTall(paper)) {
        const part = renderGray(image, box, partWidth, 2000, whole.levels, quality);
        if (part) parts.push(part.dataUrl);
      }
      const size = whole.dataUrl.length + parts.reduce((n, p) => n + p.length, 0);
      if (size <= SEND_BUDGET_CHARS) return { image: whole.dataUrl, parts };
      if (whole.dataUrl.length <= SEND_BUDGET_CHARS && quality === 0.75) return { image: whole.dataUrl, parts: [] };
    }
  } catch {
    // 下のいつもの写真にする
  }
  return { image: await fileToReadableReceipt(file), parts: [] };
}
