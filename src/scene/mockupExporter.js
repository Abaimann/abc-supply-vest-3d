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

export function buildMockupFilename({ mode = 'dual', transparent = false, colorName = 'vest' } = {}) {
  const colorSlug = slugifyName(colorName);
  const modeSlug = mode === 'dual' ? 'depan-belakang' : 'tampilan-3d';
  const bgSlug = transparent ? '-transparan' : '';
  return `abc-supply-vest-${colorSlug}-${modeSlug}${bgSlug}.png`;
}

export function composeMockupCanvas({
  viewer,
  mode = 'dual',
  transparent = false,
  meta = {},
}) {
  const colorName = meta.colorName || 'Merah Maroon';
  const colorHex = meta.colorHex || '#68091A';
  const name = meta.name || '[Nama]';
  const role = meta.role || 'Anggota';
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

    const captionRight = `${colorName} · ${name} (${role})`;
    ctx.font = '500 19px "Hanken Grotesk", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(195, 190, 184, 0.78)';
    const textW = ctx.measureText(captionRight).width;
    ctx.fillText(captionRight, 1856, 1388);
    drawSwatchDot(ctx, 1856 - textW - 20, 1388, 7, colorHex);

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

  // Col 1: Fabric color
  ctx.font = '500 16px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#8f8a84';
  ctx.fillText('WARNA KAIN', colX[0], 1412);
  drawSwatchDot(ctx, colX[0] + 10, 1450, 9, colorHex);
  ctx.font = '600 21px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#f5f3ef';
  ctx.fillText(truncateText(ctx, `${colorName} (Ripstop)`, colMaxW - 30), colX[0] + 30, 1450);

  // Col 2: Nameplate embroidery
  ctx.font = '500 16px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#8f8a84';
  ctx.fillText('BORDIR NAMA & JABATAN', colX[1], 1412);
  ctx.font = '600 21px "Hanken Grotesk", sans-serif';
  ctx.fillStyle = '#f5f3ef';
  ctx.fillText(truncateText(ctx, `${name} · ${role}`, colMaxW), colX[1], 1450);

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
