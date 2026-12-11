import * as THREE from 'three';

export const SLOT_CONFIGS = {
  front: {
    canvasW: 1024,
    canvasH: 868,       // 16.5 / 14.0 cm aspect
    baseCenterX: 0.506, // natural left chest center (x = +0.1285)
    baseCenterY: 0.664, // natural chest vertical height (z = +0.462)
    baseBoxW: 0.66,     // ~10.9 cm at scale 1.0
    baseBoxH: 0.56,     // ~7.8 cm at scale 1.0
    maxShiftX: 0.34,
    maxShiftY: 0.34,
  },
  back: {
    canvasW: 1024,
    canvasH: 1132,      // 38.0 / 42.0 cm aspect
    baseCenterX: 0.50,
    baseCenterY: 0.286, // natural upper back height (z = +0.440)
    baseBoxW: 0.68,     // ~25.8 cm at scale 1.0
    baseBoxH: 0.46,     // ~19.3 cm at scale 1.0
    maxShiftX: 0.32,
    maxShiftY: 0.42,
  },
};

export function createSlotCanvasAndTexture(slotKey) {
  const cfg = SLOT_CONFIGS[slotKey] || SLOT_CONFIGS.front;
  const canvas = document.createElement('canvas');
  canvas.width = cfg.canvasW;
  canvas.height = cfg.canvasH;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 8;
  return { canvas, texture };
}

export function renderArtworkToSlot(
  canvas,
  sourceCanvas,
  slotKey,
  { offsetX = 0, offsetY = 0, scale = 1 } = {}
) {
  const cfg = SLOT_CONFIGS[slotKey] || SLOT_CONFIGS.front;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, cfg.canvasW, cfg.canvasH);
  if (!sourceCanvas) return;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const boxW = cfg.canvasW * cfg.baseBoxW * scale;
  const boxH = cfg.canvasH * cfg.baseBoxH * scale;
  const srcW = sourceCanvas.width || boxW;
  const srcH = sourceCanvas.height || boxH;

  const fitScale = Math.min(boxW / srcW, boxH / srcH);
  const drawW = srcW * fitScale;
  const drawH = srcH * fitScale;

  const cx = (cfg.baseCenterX + offsetX * cfg.maxShiftX) * cfg.canvasW;
  const cy = (cfg.baseCenterY - offsetY * cfg.maxShiftY) * cfg.canvasH;
  ctx.drawImage(sourceCanvas, cx - drawW * 0.5, cy - drawH * 0.5, drawW, drawH);
}
