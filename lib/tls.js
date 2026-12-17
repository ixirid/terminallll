'use strict';
/**
 * Камера в браузере телефона работает только по HTTPS, поэтому сервер поднимает HTTPS.
 * Сертификат самоподписанный: создаётся при первом запуске и включает ваши IP в локальной сети.
 * Свой (доверенный, например mkcert) сертификат: LUMEN_TLS_KEY и LUMEN_TLS_CERT.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const selfsigned = require('selfsigned');

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) {
      if ((i.family === 'IPv4' || i.family === 4) && !i.internal) out.push(i.address);
    }
  }
  return out;
}

function ensureCert(dir, ips) {
  if (process.env.LUMEN_TLS_KEY && process.env.LUMEN_TLS_CERT) {
    return {
      key: fs.readFileSync(process.env.LUMEN_TLS_KEY),
      cert: fs.readFileSync(process.env.LUMEN_TLS_CERT),
      custom: true,
    };
  }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const keyFile = path.join(dir, 'key.pem');
  const certFile = path.join(dir, 'cert.pem');
  const metaFile = path.join(dir, 'meta.json');
  const wanted = [...new Set(ips)].sort();

  try {
    const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    const fresh = Date.now() - meta.createdAt < 700 * 24 * 3600 * 1000;
    if (fresh && wanted.every((ip) => meta.ips.includes(ip))) {
      return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile), custom: false };
    }
  } catch {
    /* сертификата ещё нет — создаём */
  }

  const altNames = [
    { type: 2, value: 'localhost' },
    { type: 7, ip: '127.0.0.1' },
    ...wanted.map((ip) => ({ type: 7, ip })),
  ];
  const pems = selfsigned.generate([{ name: 'commonName', value: 'Lumen Bank' }], {
    days: 800,
    keySize: 2048,
    algorithm: 'sha256',
    extensions: [
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true },
      { name: 'subjectAltName', altNames },
    ],
  });
  fs.writeFileSync(keyFile, pems.private, { mode: 0o600 });
  fs.writeFileSync(certFile, pems.cert, { mode: 0o600 });
  fs.writeFileSync(metaFile, JSON.stringify({ ips: wanted, createdAt: Date.now() }));
  return { key: Buffer.from(pems.private), cert: Buffer.from(pems.cert), custom: false };
}

module.exports = { ensureCert, lanAddresses };
