const express = require('express');
const http = require('http');
const https = require('https');
const fs = require('fs');
const { Server } = require('socket.io');
const path = require('path');
const config = require('./config');
const socketHandler = require('./socketHandler');

const app = express();

// Try HTTPS with self-signed certs (needed for torch on mobile over LAN)
let server;
let protocol = 'http';
const certPath = path.join(__dirname, '..', 'certs');
const keyFile = path.join(certPath, 'key.pem');
const certFile = path.join(certPath, 'cert.pem');

if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
  const sslOptions = {
    key: fs.readFileSync(keyFile),
    cert: fs.readFileSync(certFile),
  };
  server = https.createServer(sslOptions, app);
  protocol = 'https';
} else {
  server = http.createServer(app);
}

const io = new Server(server, {
  perMessageDeflate: false,
  httpCompression: false,
  cors: { origin: '*' },
});

app.use(express.json());

// Operator login — validates password against OPERATOR_KEY
app.post('/operator/auth', (req, res) => {
  const password = req.body && req.body.password;
  if (password && password === config.OPERATOR_KEY) {
    return res.json({ ok: true, token: config.OPERATOR_KEY });
  }
  return res.status(401).json({ ok: false, error: 'Invalid password' });
});

// Serve static files
app.use('/audience', express.static(path.join(__dirname, '..', 'public', 'audience')));
app.use('/operator', express.static(path.join(__dirname, '..', 'public', 'operator')));
app.use('/shared', express.static(path.join(__dirname, '..', 'shared')));

// Root redirects to audience
app.get('/', (req, res) => {
  res.redirect('/audience/');
});

// Setup socket handlers
socketHandler.setup(io);

server.listen(config.PORT, '127.0.0.1', () => {
  console.log(`\n  KRAKEN - Crowd Lighting System`);
  console.log(`  ==============================`);
  console.log(`  Protocol: ${protocol.toUpperCase()}`);
  console.log(`  Server:   ${protocol}://localhost:${config.PORT}`);
  console.log(`  Audience: ${protocol}://localhost:${config.PORT}/audience/`);
  console.log(`  Operator: ${protocol}://localhost:${config.PORT}/operator/?key=${config.OPERATOR_KEY}`);
  if (protocol === 'http') {
    console.log(`\n  NOTE: Torch requires HTTPS on mobile over LAN.`);
    console.log(`  Run: npm run gen-certs  (then restart)`);
  }
  console.log();
});
