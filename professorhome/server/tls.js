/* The certificate for the HTTPS port (server.js). Browsers only give a page the microphone on https:// (or localhost),
 * so voice notes need it. Put your own cert.pem + key.pem in DATA_DIR/tls, or let this make a self-signed pair once
 * (needs the openssl command, which the Docker image has). A self-signed certificate shows a warning: the kiosk app
 * accepts it (setting "Accept self-signed certificates"); in a browser tap Advanced → Proceed. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function read(dir) {
  const cert = path.join(dir, 'cert.pem'), key = path.join(dir, 'key.pem');
  if (!fs.existsSync(cert) || !fs.existsSync(key)) return null;
  return { cert: fs.readFileSync(cert), key: fs.readFileSync(key), selfSigned: fs.existsSync(path.join(dir, '.self-signed')) };
}

exports.ensure = function (dir) {
  try {
    const have = read(dir);
    if (have) return have;
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '3650',
      '-keyout', path.join(dir, 'key.pem'), '-out', path.join(dir, 'cert.pem'),
      '-subj', '/CN=ProfessorHome', '-addext', 'subjectAltName=DNS:professorhome,DNS:localhost,IP:127.0.0.1'], { stdio: 'ignore', timeout: 60000 });
    fs.writeFileSync(path.join(dir, '.self-signed'), 'made by ProfessorHome; delete cert.pem, key.pem and this file to make a new one\n');
    try { fs.chmodSync(path.join(dir, 'key.pem'), 0o600); } catch (e) { /* not on every disk */ }
    console.log('Made a self-signed certificate in ' + dir);
    return read(dir);
  } catch (e) {
    console.log('HTTPS is off (no certificate in ' + dir + ' and openssl could not make one: ' + e.message + ')');
    return null;
  }
};
