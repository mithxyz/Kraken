const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const certDir = path.join(__dirname, '..', 'certs');

if (!fs.existsSync(certDir)) {
  fs.mkdirSync(certDir);
}

const keyFile = path.join(certDir, 'key.pem');
const certFile = path.join(certDir, 'cert.pem');

if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
  console.log('Certs already exist in /certs. Delete them to regenerate.');
  process.exit(0);
}

// Get local IP addresses for SAN
const interfaces = os.networkInterfaces();
const ips = ['127.0.0.1'];
for (const iface of Object.values(interfaces)) {
  for (const addr of iface) {
    if (addr.family === 'IPv4' && !addr.internal) {
      ips.push(addr.address);
    }
  }
}

const san = ips.map((ip, i) => `IP.${i + 1}:${ip}`).join(',');

console.log('Generating self-signed certs for:', ips.join(', '));

try {
  execSync(
    `openssl req -x509 -newkey rsa:2048 -keyout "${keyFile}" -out "${certFile}" ` +
    `-days 365 -nodes -subj "/CN=Kraken Local" ` +
    `-addext "subjectAltName=${san}"`,
    { stdio: 'pipe' }
  );
  console.log(`\nCerts created:`);
  console.log(`  Key:  ${keyFile}`);
  console.log(`  Cert: ${certFile}`);
  console.log(`\nRestart the server to use HTTPS.`);
  console.log(`On phones, you may need to accept the self-signed cert warning.`);
} catch (e) {
  console.error('openssl not found. Install OpenSSL or generate certs manually.');
  console.error('Alternatively on Windows, you can use mkcert: https://github.com/FiloSottile/mkcert');
  process.exit(1);
}
