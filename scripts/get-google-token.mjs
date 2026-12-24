#!/usr/bin/env node
/**
 * Helper interaktif untuk membuat GOOGLE_OAUTH_REFRESH_TOKEN (akun Gmail pribadi)
 * agar upload Google Drive menggunakan kuota akun pribadi Anda (bukan Service Account 0 GB).
 *
 * Cara pakai:
 *   1. Pastikan GOOGLE_OAUTH_CLIENT_ID dan GOOGLE_OAUTH_CLIENT_SECRET sudah diisi di .env.local
 *      (atau kirim lewat env).
 *   2. Jalankan: node scripts/get-google-token.mjs
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k] && v) process.env[k] = v;
  }
}

loadEnvLocal();

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((res) => rl.question(q, (ans) => res(ans.trim())));

const PORT = 3456;
const REDIRECT_URI = `http://localhost:${PORT}/oauth2callback`;
const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/spreadsheets',
].join(' ');

async function main() {
  let clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || '';
  let clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || '';

  if (!clientId) {
    clientId = await ask('Masukkan GOOGLE_OAUTH_CLIENT_ID: ');
  }
  if (!clientSecret) {
    clientSecret = await ask('Masukkan GOOGLE_OAUTH_CLIENT_SECRET: ');
  }
  if (!clientId || !clientSecret) {
    console.error('Client ID dan Client Secret wajib diisi.');
    process.exit(1);
  }

  const authUrl =
    'https://accounts.google.com/o/oauth2/v2/auth?' +
    new URLSearchParams({
      client_id: clientId,
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      scope: SCOPES,
      access_type: 'offline',
      prompt: 'consent',
    }).toString();

  console.log('\n1. Pastikan Redirect URI berikut sudah ditambahkan di Google Cloud Console:');
  console.log(`   ${REDIRECT_URI}\n`);
  console.log('2. Buka URL berikut di browser (login dengan akun Gmail pemilik folder Drive & Sheets):');
  console.log(`\n   ${authUrl}\n`);
  console.log(`Menunggu callback di http://localhost:${PORT} ...\n`);

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
    if (reqUrl.pathname !== '/oauth2callback') {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const code = reqUrl.searchParams.get('code');
    if (!code) {
      res.writeHead(400);
      res.end('Authorization code tidak ditemukan.');
      return;
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: REDIRECT_URI,
          grant_type: 'authorization_code',
        }).toString(),
      });

      const data = await tokenRes.json();
      if (!tokenRes.ok || !data.refresh_token) {
        console.error('Gagal menukar token:', data);
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Gagal mendapatkan refresh_token. Lihat terminal.');
        return;
      }

      console.log('=== BERHASIL! Salin nilai berikut ke .env.local dan Vercel ===\n');
      console.log(`GOOGLE_OAUTH_CLIENT_ID=${clientId}`);
      console.log(`GOOGLE_OAUTH_CLIENT_SECRET=${clientSecret}`);
      console.log(`GOOGLE_OAUTH_REFRESH_TOKEN=${data.refresh_token}\n`);

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<h2>Berhasil!</h2><p>Refresh token sudah tampil di terminal. Anda boleh menutup tab ini.</p>'
      );
    } catch (err) {
      console.error(err);
      res.writeHead(500);
      res.end('Error internal.');
    } finally {
      rl.close();
      setTimeout(() => server.close(() => process.exit(0)), 500);
    }
  });

  server.listen(PORT);
}

main();
