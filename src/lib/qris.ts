import QRCode from 'qrcode';

export interface TlvNode {
  tag: string;
  value: string;
}

/**
 * EMVCo QRIS CRC16-CCITT (polynomial 0x1021, initial value 0xFFFF).
 * Returns uppercase 4-character hex string.
 */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function parseEmvTlv(payload: string): TlvNode[] {
  const nodes: TlvNode[] = [];
  let i = 0;
  while (i + 4 <= payload.length) {
    const tag = payload.slice(i, i + 2);
    const lenStr = payload.slice(i + 2, i + 4);
    const len = Number.parseInt(lenStr, 10);
    if (Number.isNaN(len) || len < 0 || i + 4 + len > payload.length) {
      throw new Error(`Invalid EMVCo TLV at position ${i} (tag=${tag}, len=${lenStr})`);
    }
    const value = payload.slice(i + 4, i + 4 + len);
    nodes.push({ tag, value });
    i += 4 + len;
  }
  return nodes;
}

function encodeTlv(tag: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${tag}${len}${value}`;
}

/**
 * Convert a Static EMVCo QRIS string into a Dynamic QRIS string:
 * - Tag 01 changed from '11' (static) to '12' (dynamic)
 * - Removes any existing Tag 54 & Tag 63
 * - Inserts Tag 54 (transaction amount integer string) before Tag 58
 * - Appends '6304' + freshly computed CRC16-CCITT checksum
 */
export function convertStaticToDynamicQris(staticQris: string, amountIdr: number): string {
  const trimmed = String(staticQris || '').trim();
  if (!trimmed) {
    throw new Error('STATIC_QRIS_STRING belum diatur di environment.');
  }

  const amount = Math.round(amountIdr);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Nominal QRIS harus lebih dari Rp 0.');
  }

  const nodes = parseEmvTlv(trimmed);
  const amountStr = String(amount);
  const rebuilt: string[] = [];
  let insertedAmount = false;

  for (const node of nodes) {
    if (node.tag === '63' || node.tag === '54') {
      continue;
    }

    if (node.tag === '01') {
      rebuilt.push(encodeTlv('01', '12'));
      continue;
    }

    if (node.tag === '58' && !insertedAmount) {
      rebuilt.push(encodeTlv('54', amountStr));
      insertedAmount = true;
    }

    rebuilt.push(encodeTlv(node.tag, node.value));
  }

  if (!insertedAmount) {
    rebuilt.push(encodeTlv('54', amountStr));
  }

  const payloadWithoutCrc = `${rebuilt.join('')}6304`;
  const crc = crc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}

export function extractMerchantInfo(qrisString: string): {
  merchantName: string;
  merchantCity: string;
} {
  try {
    const nodes = parseEmvTlv(String(qrisString || '').trim());
    const name = nodes.find((n) => n.tag === '59')?.value ?? 'ABC Supply';
    const city = nodes.find((n) => n.tag === '60')?.value ?? 'Indonesia';
    return { merchantName: name, merchantCity: city };
  } catch {
    return { merchantName: 'ABC Supply', merchantCity: 'Indonesia' };
  }
}

export async function generateQrisQrAssets(dynamicQris: string): Promise<{
  pngBuffer: Buffer;
  dataUrl: string;
}> {
  const pngBuffer = await QRCode.toBuffer(dynamicQris, {
    type: 'png',
    width: 640,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111114',
      light: '#FFFFFF',
    },
  });

  const dataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;
  return { pngBuffer, dataUrl };
}
