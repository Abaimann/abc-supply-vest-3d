import nodemailer from 'nodemailer';
import { formatIDR, OrderPricingResult, PaymentSchemeId } from './pricing';

export interface InvoiceEmailPayload {
  invoiceNo: string;
  createdAtLabel: string;
  customerName: string;
  customerWa: string;
  customerEmail: string;
  groupName: string;
  menuLabel: string;
  colorDisplay: string;
  paymentScheme: PaymentSchemeId;
  pricing: OrderPricingResult;
  qrisPngBuffer: Buffer;
  whatsappUrl: string;
  merchantName: string;
  merchantCity: string;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim()
  );
}

export async function sendOrderInvoiceEmail(payload: InvoiceEmailPayload): Promise<void> {
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '').trim();
  const adminCc = process.env.ADMIN_CC_EMAIL?.trim() || gmailUser;

  if (!gmailUser || !gmailPass) {
    throw new Error('GMAIL_USER atau GMAIL_APP_PASSWORD belum dikonfigurasi.');
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: gmailUser,
      pass: gmailPass,
    },
  });

  const schemeLabel =
    payload.paymentScheme === 'dp50'
      ? `DP ${payload.pricing.dpPercentApplied}%`
      : 'Bayar Lunas 100%';

  const jumboRowsHtml =
    payload.pricing.jumboBreakdown.length > 0
      ? payload.pricing.jumboBreakdown
          .map(
            (item) => `
          <tr>
            <td style="padding:8px 0;color:#4a4640;font-size:14px;">Tambahan Ukuran ${escapeHtml(item.size)} (${item.count} × ${formatIDR(item.feePerPcs)})</td>
            <td style="padding:8px 0;color:#151417;font-size:14px;text-align:right;font-weight:600;">${formatIDR(item.subtotal)}</td>
          </tr>`
          )
          .join('')
      : `
          <tr>
            <td style="padding:8px 0;color:#6c665d;font-size:14px;">Tambahan Ukuran Jumbo (S–XXL)</td>
            <td style="padding:8px 0;color:#151417;font-size:14px;text-align:right;">Rp 0</td>
          </tr>`;

  const remainingRowHtml =
    payload.pricing.remainingBalance > 0
      ? `
          <tr>
            <td style="padding:10px 0 0;color:#6c665d;font-size:14px;">Sisa Pelunasan</td>
            <td style="padding:10px 0 0;color:#b45309;font-size:15px;text-align:right;font-weight:700;">${formatIDR(payload.pricing.remainingBalance)}</td>
          </tr>`
      : '';

  const html = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <title>Invoice ${escapeHtml(payload.invoiceNo)} — ABC Supply</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f2ed;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#151417;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f2ed;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e6e2da;">
            <tr>
              <td style="background:#151417;padding:24px 24px 20px;">
                <div style="font-size:18px;font-weight:700;letter-spacing:0.12em;color:#f0c441;">ABC SUPPLY</div>
                <div style="margin-top:6px;font-size:20px;font-weight:700;color:#ffffff;">Invoice Pemesanan Paket KKN</div>
                <div style="margin-top:4px;font-size:13px;color:#b8b2a8;">No. Invoice: <strong style="color:#ffffff;">${escapeHtml(payload.invoiceNo)}</strong> &nbsp;·&nbsp; ${escapeHtml(payload.createdAtLabel)}</div>
              </td>
            </tr>

            <tr>
              <td style="padding:20px 24px;">
                <p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#3d3a36;">
                  Halo <strong>${escapeHtml(payload.customerName)}</strong>, pesanan untuk kelompok <strong>${escapeHtml(payload.groupName)}</strong> sudah kami terima. Silakan selesaikan pembayaran menggunakan QRIS Dinamis di bawah ini.
                </p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8f7f4;border:1px solid #e6e2da;border-radius:8px;padding:12px 16px;margin-bottom:16px;">
                  <tr>
                    <td style="padding:4px 0;font-size:13px;color:#6c665d;">Nama Kelompok</td>
                    <td style="padding:4px 0;font-size:13px;color:#151417;text-align:right;font-weight:600;">${escapeHtml(payload.groupName)}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;font-size:13px;color:#6c665d;">WhatsApp</td>
                    <td style="padding:4px 0;font-size:13px;color:#151417;text-align:right;font-weight:600;">${escapeHtml(payload.customerWa)}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;font-size:13px;color:#6c665d;">Menu Vest</td>
                    <td style="padding:4px 0;font-size:13px;color:#151417;text-align:right;font-weight:600;">${escapeHtml(payload.menuLabel)}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;font-size:13px;color:#6c665d;">Warna Vest</td>
                    <td style="padding:4px 0;font-size:13px;color:#151417;text-align:right;font-weight:600;">${escapeHtml(payload.colorDisplay)}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;font-size:13px;color:#6c665d;">Total Jumlah</td>
                    <td style="padding:4px 0;font-size:13px;color:#151417;text-align:right;font-weight:600;">${payload.pricing.totalPcs} pcs</td>
                  </tr>
                </table>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #e6e2da;border-bottom:1px solid #e6e2da;padding:8px 0;margin-bottom:16px;">
                  <tr>
                    <td style="padding:8px 0;color:#4a4640;font-size:14px;">Subtotal Paket (${payload.pricing.totalPcs} × ${formatIDR(payload.pricing.unitPrice)})</td>
                    <td style="padding:8px 0;color:#151417;font-size:14px;text-align:right;font-weight:600;">${formatIDR(payload.pricing.baseSubtotal)}</td>
                  </tr>
                  ${jumboRowsHtml}
                  <tr>
                    <td style="padding:8px 0;border-top:1px dashed #d6d0c4;color:#151417;font-size:14px;font-weight:700;">Total Tagihan</td>
                    <td style="padding:8px 0;border-top:1px dashed #d6d0c4;color:#151417;font-size:14px;text-align:right;font-weight:700;">${formatIDR(payload.pricing.grandTotal)}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#4a4640;font-size:14px;">Skema Pembayaran (${escapeHtml(schemeLabel)})</td>
                    <td style="padding:6px 0;color:#151417;font-size:14px;text-align:right;">${formatIDR(payload.pricing.payableBase)}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#4a4640;font-size:14px;">Kode Unik Mutasi</td>
                    <td style="padding:6px 0;color:#151417;font-size:14px;text-align:right;">+${formatIDR(payload.pricing.uniqueCode)}</td>
                  </tr>
                  ${remainingRowHtml}
                </table>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#151417;border-radius:10px;padding:16px;text-align:center;margin-bottom:20px;">
                  <tr>
                    <td>
                      <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#d6d0c4;">Nominal Yang Harus Dibayar</div>
                      <div style="margin-top:4px;font-size:26px;font-weight:800;color:#f0c441;">${formatIDR(payload.pricing.payableWithUniqueCode)}</div>
                      <div style="margin-top:2px;font-size:12px;color:#b8b2a8;">Scan QRIS Dinamis (${escapeHtml(payload.merchantName)} — ${escapeHtml(payload.merchantCity)})</div>
                      <div style="margin-top:14px;">
                        <img src="cid:qris-dynamic" alt="QRIS Dinamis ${escapeHtml(payload.invoiceNo)}" width="240" height="240" style="display:inline-block;background:#ffffff;padding:10px;border-radius:10px;" />
                      </div>
                      <div style="margin-top:10px;font-size:12px;color:#b8b2a8;">Gambar QRIS juga terlampir di email ini (${escapeHtml(`QRIS-${payload.invoiceNo}.png`)})</div>
                    </td>
                  </tr>
                </table>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td align="center">
                      <a href="${escapeHtml(payload.whatsappUrl)}" target="_blank" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;padding:14px 24px;border-radius:8px;">
                        Kirim Bukti Pembayaran ke WhatsApp Admin
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td style="background:#f8f7f4;border-top:1px solid #e6e2da;padding:14px 24px;text-align:center;font-size:12px;color:#6c665d;">
                Email ini dikirim otomatis oleh Sistem Pemesanan ABC Supply. Status pesanan: <strong>Menunggu Konfirmasi Admin</strong>.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  await transporter.sendMail({
    from: `"ABC Supply" <${gmailUser}>`,
    to: payload.customerEmail,
    cc: adminCc && adminCc !== payload.customerEmail ? adminCc : undefined,
    subject: `[ABC Supply] Invoice ${payload.invoiceNo} — ${payload.groupName}`,
    html,
    attachments: [
      {
        filename: `QRIS-${payload.invoiceNo}.png`,
        content: payload.qrisPngBuffer,
        contentType: 'image/png',
        cid: 'qris-dynamic',
      },
    ],
  });
}
