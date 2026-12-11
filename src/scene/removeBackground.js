/**
 * Automatic client-side background removal & tight bounding-box trim
 * for uploaded user logos and back vest designs.
 */

function colorDist(r, g, b, bgR, bgG, bgB) {
  const dr = r - bgR;
  const dg = g - bgG;
  const db = b - bgB;
  return Math.sqrt(0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db) * 1.55;
}

function estimateBorderBackground(data, w, h) {
  const buckets = new Map();
  const samplePixel = (x, y) => {
    const off = (y * w + x) * 4;
    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];
    const qr = r >> 3;
    const qg = g >> 3;
    const qb = b >> 3;
    const key = (qr << 10) | (qg << 5) | qb;
    let entry = buckets.get(key);
    if (!entry) {
      entry = { count: 0, sumR: 0, sumG: 0, sumB: 0 };
      buckets.set(key, entry);
    }
    entry.count += 1;
    entry.sumR += r;
    entry.sumG += g;
    entry.sumB += b;
  };

  for (let x = 0; x < w; x += 1) {
    samplePixel(x, 0);
    if (h > 1) samplePixel(x, h - 1);
  }
  for (let y = 1; y < h - 1; y += 1) {
    samplePixel(0, y);
    if (w > 1) samplePixel(w - 1, y);
  }

  let best = null;
  for (const entry of buckets.values()) {
    if (!best || entry.count > best.count) {
      best = entry;
    }
  }
  if (!best || best.count === 0) return [255, 255, 255];
  return [
    best.sumR / best.count,
    best.sumG / best.count,
    best.sumB / best.count,
  ];
}

export function processUploadedArtwork(img, { removeBg = true, tolerance = 32 } = {}) {
  const srcW = img.naturalWidth || img.width || 512;
  const srcH = img.naturalHeight || img.height || 512;
  const maxDim = 1024;
  const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * ratio));
  const h = Math.max(1, Math.round(srcH * ratio));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const { data } = imgData;

  // Detect already-transparent artwork along image perimeter
  let borderTotal = 0;
  let borderTransparent = 0;
  for (let x = 0; x < w; x += 1) {
    borderTotal += h > 1 ? 2 : 1;
    if (data[x * 4 + 3] < 200) borderTransparent += 1;
    if (h > 1 && data[((h - 1) * w + x) * 4 + 3] < 200) borderTransparent += 1;
  }
  for (let y = 1; y < h - 1; y += 1) {
    borderTotal += w > 1 ? 2 : 1;
    if (data[y * w * 4 + 3] < 200) borderTransparent += 1;
    if (w > 1 && data[(y * w + (w - 1)) * 4 + 3] < 200) borderTransparent += 1;
  }

  const wasAlreadyTransparent = borderTotal > 0 && borderTransparent / borderTotal > 0.08;
  const bgRemoved = Boolean(removeBg && !wasAlreadyTransparent);

  if (bgRemoved) {
    const [bgR, bgG, bgB] = estimateBorderBackground(data, w, h);
    const totalPixels = w * h;
    const isBg = new Uint8Array(totalPixels);
    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    let qHead = 0;
    let qTail = 0;

    const trySeed = (idx) => {
      if (visited[idx]) return;
      const off = idx * 4;
      if (data[off + 3] < 200 || colorDist(data[off], data[off + 1], data[off + 2], bgR, bgG, bgB) <= tolerance) {
        visited[idx] = 1;
        isBg[idx] = 1;
        queue[qTail++] = idx;
      }
    };

    for (let x = 0; x < w; x += 1) {
      trySeed(x);
      if (h > 1) trySeed((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y += 1) {
      trySeed(y * w);
      if (w > 1) trySeed(y * w + (w - 1));
    }

    // 1. Exterior border-connected flood fill
    while (qHead < qTail) {
      const idx = queue[qHead++];
      const x = idx % w;
      const y = (idx - x) / w;

      const neighbors = [];
      if (x > 0) neighbors.push(idx - 1);
      if (x + 1 < w) neighbors.push(idx + 1);
      if (y > 0) neighbors.push(idx - w);
      if (y + 1 < h) neighbors.push(idx + w);

      for (let i = 0; i < neighbors.length; i += 1) {
        const nIdx = neighbors[i];
        if (visited[nIdx]) continue;
        visited[nIdx] = 1;
        const off = nIdx * 4;
        if (data[off + 3] < 200 || colorDist(data[off], data[off + 1], data[off + 2], bgR, bgG, bgB) <= tolerance) {
          isBg[nIdx] = 1;
          queue[qTail++] = nIdx;
        }
      }
    }

    // 2. Small enclosed holes (letter counters like O, A, P, R) < 5% of total image area
    const tightTol = tolerance * 0.65;
    const maxHoleArea = totalPixels * 0.05;
    const compVisited = new Uint8Array(totalPixels);
    const compNodes = new Int32Array(totalPixels);

    for (let start = 0; start < totalPixels; start += 1) {
      if (isBg[start] || compVisited[start]) continue;
      const sOff = start * 4;
      if (colorDist(data[sOff], data[sOff + 1], data[sOff + 2], bgR, bgG, bgB) > tightTol) continue;

      let cHead = 0;
      let cTail = 0;
      compVisited[start] = 1;
      compNodes[cTail++] = start;

      while (cHead < cTail) {
        const idx = compNodes[cHead++];
        const x = idx % w;
        const y = (idx - x) / w;

        const neighbors = [];
        if (x > 0) neighbors.push(idx - 1);
        if (x + 1 < w) neighbors.push(idx + 1);
        if (y > 0) neighbors.push(idx - w);
        if (y + 1 < h) neighbors.push(idx + w);

        for (let i = 0; i < neighbors.length; i += 1) {
          const nIdx = neighbors[i];
          if (isBg[nIdx] || compVisited[nIdx]) continue;
          const off = nIdx * 4;
          if (colorDist(data[off], data[off + 1], data[off + 2], bgR, bgG, bgB) <= tightTol) {
            compVisited[nIdx] = 1;
            compNodes[cTail++] = nIdx;
          }
        }
      }

      if (cTail > 0 && cTail < maxHoleArea) {
        for (let i = 0; i < cTail; i += 1) {
          isBg[compNodes[i]] = 1;
        }
      }
    }

    for (let idx = 0; idx < totalPixels; idx += 1) {
      if (isBg[idx]) {
        data[idx * 4 + 3] = 0;
      }
    }

    // 3. Two-pixel soft edge feather + color decontamination (defringing)
    const softBand = 24;
    const lowThresh = tolerance * 0.85;
    const updates = [];

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = y * w + x;
        if (isBg[idx]) continue;

        let nearBg = false;
        for (let dy = -2; dy <= 2 && !nearBg; dy += 1) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -2; dx <= 2; dx += 1) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            if (isBg[ny * w + nx]) {
              nearBg = true;
              break;
            }
          }
        }
        if (!nearBg) continue;

        const off = idx * 4;
        const r = data[off];
        const g = data[off + 1];
        const b = data[off + 2];
        const dist = colorDist(r, g, b, bgR, bgG, bgB);
        if (dist < tolerance + softBand) {
          const alphaNorm = Math.max(0, Math.min(1, (dist - lowThresh) / softBand));
          const safeA = Math.max(alphaNorm, 0.18);
          const nr = Math.max(0, Math.min(255, Math.round((r - (1 - alphaNorm) * bgR) / safeA)));
          const ng = Math.max(0, Math.min(255, Math.round((g - (1 - alphaNorm) * bgG) / safeA)));
          const nb = Math.max(0, Math.min(255, Math.round((b - (1 - alphaNorm) * bgB) / safeA)));
          const na = Math.round(data[off + 3] * alphaNorm);
          updates.push(off, nr, ng, nb, na);
        }
      }
    }

    for (let i = 0; i < updates.length; i += 5) {
      const off = updates[i];
      data[off] = updates[i + 1];
      data[off + 1] = updates[i + 2];
      data[off + 2] = updates[i + 3];
      data[off + 4] = updates[i + 4];
    }

    ctx.putImageData(imgData, 0, 0);
  }

  // Auto-trim transparent margin around tight foreground bounds
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX >= minX && maxY >= minY) {
    const fgW = maxX - minX + 1;
    const fgH = maxY - minY + 1;
    const padX = Math.max(2, Math.round(fgW * 0.02));
    const padY = Math.max(2, Math.round(fgH * 0.02));
    const outCanvas = document.createElement('canvas');
    outCanvas.width = fgW + padX * 2;
    outCanvas.height = fgH + padY * 2;
    const outCtx = outCanvas.getContext('2d');
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(workCanvas, minX, minY, fgW, fgH, padX, padY, fgW, fgH);
    return { canvas: outCanvas, wasAlreadyTransparent, bgRemoved };
  }

  return { canvas: workCanvas, wasAlreadyTransparent, bgRemoved };
}
