/**
 * レシート写真を読み取りやすくするための計算(画面やcanvasに依存しない部分)。
 * imageUtils.ts から使う。ここは数字の配列だけを扱うので、そのまま試験もできる。
 */

export type Box = { x: number; y: number; width: number; height: number };

/** RGBA の並びを明るさ(0〜255)の並びにする。 */
export function toGray(rgba: Uint8ClampedArray | Uint8Array, pixelCount: number): Uint8Array {
  const gray = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    gray[i] = (rgba[o] * 299 + rgba[o + 1] * 587 + rgba[o + 2] * 114) / 1000;
  }
  return gray;
}

/** 大津の方法で、明るい部分と暗い部分を分けるしきい値を決める。 */
export function otsuThreshold(gray: Uint8Array): number {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let bestVar = -1;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > bestVar) {
      bestVar = between;
      best = t;
    }
  }
  return best;
}

/** 値が min 以上の並びのうち、一番長いひと続きを返す(短い切れ目は続きとみなす)。 */
function longestRun(values: number[], min: number, maxGap: number): [number, number] | null {
  let best: [number, number] | null = null;
  let start = -1;
  let lastOn = -1;
  for (let i = 0; i <= values.length; i++) {
    const on = i < values.length && values[i] >= min;
    if (on) {
      if (start < 0) start = i;
      lastOn = i;
    } else if (start >= 0 && (i === values.length || i - lastOn > maxGap)) {
      if (!best || lastOn - start > best[1] - best[0]) best = [start, lastOn];
      start = -1;
    }
  }
  return best;
}

/**
 * 写真の中のレシートの紙(明るい部分)の範囲を探す。はっきり分かるときだけ返し、
 * 迷うとき(白い机の上、紙が写真いっぱい、暗すぎる写真など)は null にして写真全体を使う。
 * 文字を切ってしまわないように、見つけた範囲より少し広めに返す。
 */
export function findPaperBox(gray: Uint8Array, width: number, height: number): Box | null {
  if (width < 20 || height < 20) return null;
  const threshold = otsuThreshold(gray);

  // 明るい部分と暗い部分の差が小さい写真は、紙と背景の区別がつかないので切り抜かない
  let brightSum = 0;
  let brightCount = 0;
  let darkSum = 0;
  for (let i = 0; i < gray.length; i++) {
    if (gray[i] > threshold) {
      brightSum += gray[i];
      brightCount++;
    } else darkSum += gray[i];
  }
  const darkCount = gray.length - brightCount;
  if (brightCount === 0 || darkCount === 0) return null;
  if (brightSum / brightCount - darkSum / darkCount < 50) return null;

  const colFrac: number[] = new Array(width).fill(0);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) if (gray[row + x] > threshold) colFrac[x]++;
  }
  for (let x = 0; x < width; x++) colFrac[x] /= height;
  const cols = longestRun(colFrac, 0.3, Math.max(2, Math.round(width * 0.02)));
  if (!cols) return null;

  const rowFrac: number[] = new Array(height).fill(0);
  const colWidth = cols[1] - cols[0] + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let n = 0;
    for (let x = cols[0]; x <= cols[1]; x++) if (gray[row + x] > threshold) n++;
    rowFrac[y] = n / colWidth;
  }
  // 文字の行は暗い部分が多いので、行と行の間が少し空いても続きとみなす
  const rows = longestRun(rowFrac, 0.5, Math.max(3, Math.round(height * 0.04)));
  if (!rows) return null;

  const marginX = Math.round(width * 0.03);
  const marginY = Math.round(height * 0.03);
  const x0 = Math.max(0, cols[0] - marginX);
  const x1 = Math.min(width - 1, cols[1] + marginX);
  const y0 = Math.max(0, rows[0] - marginY);
  const y1 = Math.min(height - 1, rows[1] + marginY);
  const box = { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };

  const area = (box.width * box.height) / (width * height);
  // ほとんど全体なら切り抜く意味がなく、小さすぎるなら見つけ違いかもしれない
  if (area > 0.85 || area < 0.08) return null;
  if (box.width < width * 0.15 || box.height < height * 0.25) return null;
  return box;
}

/** 範囲の明るさを広げる(薄い感熱紙の文字を濃くする)。下と上の1%は外れ値として無視する。 */
export function stretchLevels(gray: Uint8Array): { low: number; high: number } {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const cut = gray.length * 0.01;
  let low = 0;
  let acc = 0;
  for (; low < 255; low++) {
    acc += hist[low];
    if (acc > cut) break;
  }
  let high = 255;
  acc = 0;
  for (; high > 0; high--) {
    acc += hist[high];
    if (acc > cut) break;
  }
  if (high - low < 40) return { low: 0, high: 255 }; // ほぼ真っ白などは触らない
  return { low, high };
}

/** 縦に長いレシートを、上から順に重なりつきで分ける範囲(元の範囲の中の座標)。 */
export function splitTall(box: Box, maxParts = 3): Box[] {
  const ratio = box.height / box.width;
  if (ratio < 1.8) return [];
  const count = Math.min(maxParts, Math.max(2, Math.ceil(ratio / 1.4)));
  const overlap = Math.round(box.height * 0.06);
  const step = (box.height - overlap) / count;
  const parts: Box[] = [];
  for (let i = 0; i < count; i++) {
    const y = Math.round(box.y + i * step);
    const end = i === count - 1 ? box.y + box.height : Math.round(box.y + (i + 1) * step + overlap);
    parts.push({ x: box.x, y, width: box.width, height: end - y });
  }
  return parts;
}
