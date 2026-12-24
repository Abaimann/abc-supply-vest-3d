import * as THREE from 'three';

/**
 * Render a 1024x376 embroidered nameplate canvas texture.
 * - style: 'patch'  -> black woven patch + merrowed border + optional white divider bar
 * - style: 'direct' -> transparent background, embroidered text directly onto vest fabric
 */
export function createNameplateTexture(
  nameText = '[Nama]',
  roleText = 'Anggota',
  options = {}
) {
  const style = options?.style === 'direct' ? 'direct' : 'patch';
  const width = 1024;
  const height = 376;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const safeTop = (nameText || '').trim() || '[Nama]';
  const safeBot = (roleText || '').trim();

  if (style === 'direct') {
    ctx.clearRect(0, 0, width, height);

    function drawDirectEmbroideredLine(text, centerY, maxPx, maxWidth) {
      let fontSize = maxPx;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      while (fontSize > 42) {
        ctx.font = `700 ${fontSize}px "Hanken Grotesk", "Segoe UI", sans-serif`;
        if (ctx.measureText(text).width <= maxWidth) break;
        fontSize -= 4;
      }

      ctx.save();
      ctx.strokeStyle = 'rgba(18, 18, 22, 0.32)';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, width * 0.5, centerY);
      ctx.fillStyle = '#f7f7f9';
      ctx.fillText(text, width * 0.5, centerY);
      ctx.restore();
    }

    if (safeBot) {
      drawDirectEmbroideredLine(safeTop, 112, 112, width - 90);

      const barX = 96;
      const barW = width - barX * 2;
      const barY = 186;
      const barH = 11;
      ctx.save();
      ctx.fillStyle = '#f3f3f6';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.lineWidth = 1.5;
      for (let x = barX + 6; x < barX + barW - 6; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x, barY + 1);
        ctx.lineTo(x, barY + barH - 1);
        ctx.stroke();
      }
      ctx.restore();

      drawDirectEmbroideredLine(safeBot, 274, 94, width - 120);
    } else {
      drawDirectEmbroideredLine(safeTop, height * 0.5, 126, width - 80);
    }

    // Subtle satin-stitch diagonal sheen clipped strictly to painted pixels
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = 'rgba(200, 205, 215, 0.22)';
    ctx.lineWidth = 2;
    for (let x = -height; x < width + height; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - height * 0.35, height);
      ctx.stroke();
    }
    ctx.restore();

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return texture;
  }

  // 1. Matte deep charcoal-black diagonal twill canvas backing
  ctx.fillStyle = '#121215';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 2;
  for (let i = -height; i < width + height; i += 7) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - height, height);
    ctx.stroke();
  }

  // Subtle dark fiber speckle
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  for (let y = 12; y < height - 12; y += 6) {
    for (let x = 12 + (y % 12); x < width - 12; x += 12) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // 2. Thick merrowed overlock border frame
  const bPad = 14;
  ctx.strokeStyle = '#2b2c32';
  ctx.lineWidth = 20;
  ctx.strokeRect(bPad, bPad, width - bPad * 2, height - bPad * 2);

  // Overlock stitch ticks around perimeter
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  for (let x = 12; x < width - 12; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 24);
    ctx.moveTo(x, height - 24);
    ctx.lineTo(x, height - 4);
    ctx.stroke();
  }
  for (let y = 12; y < height - 12; y += 8) {
    ctx.beginPath();
    ctx.moveTo(4, y);
    ctx.lineTo(24, y);
    ctx.moveTo(width - 24, y);
    ctx.lineTo(width - 4, y);
    ctx.stroke();
  }

  // Inner recessed stitch ditch
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(27, 27, width - 54, height - 54);

  // 3. Embroidered white text (+ optional horizontal satin-stitched separator bar)
  function drawEmbroideredLine(text, centerY, maxPx, maxWidth) {
    let fontSize = maxPx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    while (fontSize > 42) {
      ctx.font = `700 ${fontSize}px "Hanken Grotesk", "Segoe UI", sans-serif`;
      if (ctx.measureText(text).width <= maxWidth) break;
      fontSize -= 4;
    }

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.90)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#f5f5f7';
    ctx.fillText(text, width * 0.5, centerY);
    ctx.restore();

    // Subtle satin-stitch diagonal sheen clipped over text
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = 'rgba(180, 184, 195, 0.20)';
    ctx.lineWidth = 2;
    for (let x = -height; x < width + height; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, centerY - fontSize * 0.6);
      ctx.lineTo(x - 24, centerY + fontSize * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (safeBot) {
    const barX = 52;
    const barW = width - barX * 2;
    const barY = 178;
    const barH = 20;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#f2f2f4';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 8);
    ctx.fill();
    ctx.restore();

    // Satin thread ridges across horizontal separator bar
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = 1.5;
    for (let x = barX + 6; x < barX + barW - 6; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, barY + 1);
      ctx.lineTo(x, barY + barH - 1);
      ctx.stroke();
    }

    drawEmbroideredLine(safeTop, 102, 106, width - 140);
    drawEmbroideredLine(safeBot, 278, 94, width - 160);
  } else {
    drawEmbroideredLine(safeTop, height * 0.5, 118, width - 130);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
