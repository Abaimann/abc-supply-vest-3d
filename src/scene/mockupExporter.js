function slugifyName(input) {
  return String(input || 'vest')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'vest';
}

function truncateText(ctx, text, maxWidth) {
  const raw = String(text || '').trim();
  if (!raw) return '-';
  if (ctx.measureText(raw).width <= maxWidth) return raw;
  let clipped = raw;
  while (clipped.length > 1 && ctx.measureText(`${clipped}...`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

function drawSpotlight(ctx, cx, cy, radius) {
  const grad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
  grad.addColorStop(0, 'rgba(104, 24, 34, 0.26)');
  grad.addColorStop(0.55, 'rgba(54, 18, 24, 0.12)');
  grad.addColorStop(1, 'rgba(15, 14, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function drawSwatchDot(ctx, cx, cy, radius, hex) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = hex || '#68091A';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#4a4648';
  ctx.stroke();
  ctx.restore();
}

export function buildMockupFilename({
  mode = 'dual',
  transparent = false,
  colorMode = '1_warna',
  colorName = 'vest',
} = {}) {
  const prefix = colorMode === '2_warna' ? '2warna-' : '';
  const colorSlug = slugifyName(colorName);
  const modeSlug = mode === 'dual' ? 'depan-belakang' : 'tampilan-3d';
  const bgSlug = transparent ? '-transparan' : '';
  return `abc-supply-vest-${prefix}${colorSlug}-${modeSlug}${bgSlug}.png`;
}

export function composeMockupCanvas({
  viewer,
  mode = 'dual',
  transparent = false,
  meta = {},
}) {
  const colorMode = meta.colorMode === '2_warna' ? '2_warna' : '1_warna';
  const upperColorName = meta.upperColorName || meta.colorName || 'Merah Maroon';
  const upperColorHex = meta.upperColorHex || meta.colorHex || '#68091A';
  const lowerColorName = meta.lowerColorName || upperColorName;
  const lowerColorHex = meta.lowerColorHex || upperColorHex;
  const pocketColorName = meta.pocketColorName || lowerColorName;
  const pocketColorHex = meta.pocketColorHex || lowerColorHex;
  const webbingColorName = meta.webbingColorName || upperColorName;
  const hasCustomPocket = Boolean(meta.hasCustomPocket);
  const colorName = meta.colorName || upperColorName;
  const name = meta.name || '[Nama]';
  const role = typeof meta.role === 'string' ? meta.role.trim() : 'Anggota';
  const nameplateStyle = meta.nameplateStyle === 'direct' ? 'direct' : 'patch';
  const artworkSummary = meta.artworkSummary || 'Depan & belakang bawaan';
  const ganciSummary = meta.ganciSummary || 'Tanpa ganci';

  if (mode === 'current') {
    const curCanvas = viewer.captureViewCanvas({
      preset: null,
      width: 1920,
      height: 1440,
      includeFloorShadow: !transparent,
    });

    if (transparent) {
      return curCanvas;
    }

    const out = document.createElement('canvas');
    out.width = 1920;
    out.height = 1440;
    const ctx = out.getContext('2d');

    ctx.fillStyle = '#0f0e10';
    ctx.fillRect(0, 0, out.width, out.height);
    drawSpotlight(ctx, 960, 680, 680);
    ctx.drawImage(curCanvas, 0, 0);

    // Subtle footer caption
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '400 22px "Michroma", sans-serif';
    ctx.fillStyle = 'rgba(245, 243, 239, 0.78)';
    ctx.fillText('ABC SUPPLY', 64, 1388);

    const captionRight = `${colorName} · ${name}${role ? ` (${role})` : ''}`;
    ctx.font = '500 19px "Hanken Grotesk", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(195, 190, 184, 0.78)';
    const textW = ctx.measureText(captionRight).width;
    ctx.fillText(captionRight, 1856, 1388);
    const dotHexes = [upperColorHex];
    if (colorMode === '2_warna') dotHexes.push(lowerColorHex);
    if (hasCustomPocket) dotHexes.push(pocketColorHex);
    let dotX = 1856 - textW - 20;
    for (let i = dotHexes.length - 1; i >= 0; i -= 1) {
      drawSwatchDot(ctx, dotX, 1388, 7, dotHexes[i]);
      dotX -= 18;
    }

    return out;
  }

  // Dual Front & Back view mode
  const frontCanvas = viewer.captureViewCanvas({
    preset: 'front',
    width: 1120,
    height: 1240,
    includeFloorShadow: !transparent,
  });
  const backCanvas = viewer.captureViewCanvas({
    preset: 'back',
    width: 1120,
    height: 1240,
    includeFloorShadow: !transparent,
  });

  if (transparent) {
    const out = document.createElement('canvas');
    out.width = 2400;
    out.height = 1360;
    const ctx = out.getContext('2d');
    ctx.clearRect(0, 0, out.width, out.height);
    ctx.drawImage(frontCanvas, 60, 60);
    ctx.drawImage(backCanvas, 1220, 60);
    return out;
  }

  // Studio Spec Sheet (2400 x 1500)
  const out = document.createElement('canvas');
  out.width = 2400;
  out.height = 1500;
  const ctx = out.getContext('2d');

  ctx.fillStyle = '#0f0e10';
  ctx.fillRect(0, 0, out.width, out.height);
  drawSpotlight(ctx, 620, 720, 560);
  drawSpotlight(ctx, 1780, 720, 560);

  // Top header bar
  ctx.fillStyle = '#292628';
  ctx.fillRect(0, 108, 2400, 2);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = '400 28px "Michroma", sans-serif';
  ctx.fillStyle = '#f5f3ef';
  ctx.fillText('ABC SUPPLY', 84, 56);

  ctx.textAlign = 'right';
  ctx.font = '600 20px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#a59f98';
  ctx.fillText('MOCKUP SPESIFIKASI ROMPI UTILITAS', 2316, 56);

  // Center vertical divider
  ctx.fillStyle = '#232022';
  ctx.fillRect(1200, 144, 2, 1180);

  // Panel captions
  ctx.textAlign = 'center';
  ctx.font = '600 19px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#9c968f';
  ctx.fillText('TAMPAK DEPAN', 620, 160);
  ctx.fillText('TAMPAK BELAKANG', 1780, 160);

  // Front & back vest renders
  ctx.drawImage(frontCanvas, 60, 166);
  ctx.drawImage(backCanvas, 1220, 166);

  // Bottom specification bar
  ctx.fillStyle = '#151417';
  ctx.fillRect(0, 1364, 2400, 136);
  ctx.fillStyle = '#292628';
  ctx.fillRect(0, 1364, 2400, 2);

  const colX = [84, 650, 1216, 1782];
  const colMaxW = 520;
  ctx.textAlign = 'left';

  // Col 1: Fabric color (supports 1-color, 2-color yoke split, and custom pocket color)
  ctx.font = '500 16px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#8f8a84';
  ctx.fillText('WARNA KAIN', colX[0], 1402);

  if (colorMode === '2_warna') {
    drawSwatchDot(ctx, colX[0] + 10, 1436, 9, upperColorHex);
    drawSwatchDot(ctx, colX[0] + 32, 1436, 9, lowerColorHex);
    ctx.font = '600 20px "Hanken Grotesk", sans-serif';
    ctx.fillStyle = '#f5f3ef';
    ctx.fillText(
      truncateText(ctx, `${upperColorName} / ${lowerColorName}`, colMaxW - 56),
      colX[0] + 52,
      1436
    );
    drawSwatchDot(ctx, colX[0] + 10, 1468, 7, pocketColorHex);
    ctx.font = '500 16px "Hanken Grotesk", sans-serif';
    ctx.fillStyle = '#b4aea7';
    const pocketNote = `Kantong: ${pocketColorName} · Tali ring: ${webbingColorName}`;
    ctx.fillText(truncateText(ctx, pocketNote, colMaxW - 30), colX[0] + 28, 1468);
  } else if (hasCustomPocket) {
    drawSwatchDot(ctx, colX[0] + 10, 1436, 9, upperColorHex);
    ctx.font = '600 20px "Hanken Grotesk", sans-serif';
    ctx.fillStyle = '#f5f3ef';
    ctx.fillText(truncateText(ctx, `Badan: ${upperColorName}`, colMaxW - 30), colX[0] + 30, 1436);
    drawSwatchDot(ctx, colX[0] + 10, 1468, 7, pocketColorHex);
    ctx.font = '500 16px "Hanken Grotesk", sans-serif';
    ctx.fillStyle = '#b4aea7';
    ctx.fillText(truncateText(ctx, `Kantong: ${pocketColorName}`, colMaxW - 30), colX[0] + 28, 1468);
  } else {
    drawSwatchDot(ctx, colX[0] + 10, 1444, 9, upperColorHex);
    ctx.font = '600 21px "Hanken Grotesk", sans-serif';
    ctx.fillStyle = '#f5f3ef';
    ctx.fillText(truncateText(ctx, `${upperColorName} (Ripstop)`, colMaxW - 30), colX[0] + 30, 1444);
  }

  // Col 2: Nameplate embroidery
  ctx.font = '500 16px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#8f8a84';
  ctx.fillText('BORDIR NAMA & JABATAN', colX[1], 1402);
  ctx.font = '600 20px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#f5f3ef';
  const nameLine = `${name}${role ? ` · ${role}` : ''}`;
  ctx.fillText(truncateText(ctx, nameLine, colMaxW), colX[1], 1436);
  ctx.font = '500 16px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#b4aea7';
  const styleNote =
    nameplateStyle === 'direct'
      ? 'Bordir langsung (tanpa latar)'
      : 'Patch latar hitam';
  ctx.fillText(truncateText(ctx, styleNote, colMaxW), colX[1], 1468);

  // Col 3: Artwork summary
  ctx.font = '500 16px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#8f8a84';
  ctx.fillText('LOGO & DESAIN', colX[2], 1412);
  ctx.font = '600 21px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#f5f3ef';
  ctx.fillText(truncateText(ctx, artworkSummary, colMaxW), colX[2], 1450);

  // Col 4: Keychain summary
  ctx.font = '500 16px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#8f8a84';
  ctx.fillText('GANTUNGAN KUNCI', colX[3], 1412);
  ctx.font = '600 21px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#f5f3ef';
  ctx.fillText(truncateText(ctx, ganciSummary, colMaxW), colX[3], 1450);

  return out;
}

export function downloadCanvasAsPng(canvas, filename) {
  return new Promise((resolve, reject) => {
    if (!canvas) {
      reject(new Error('Canvas mockup tidak tersedia.'));
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Gagal membuat file PNG.'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve();
    }, 'image/png');
  });
}
