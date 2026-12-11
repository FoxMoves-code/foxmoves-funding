// GET /api/deck?t=<token>
// Serves the funding-pathway HTML only when presented with a valid token
// minted by /api/verify. The deck file lives beside the function (api/content),
// which is NOT part of the public static site, so it has no guessable public URL.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let DECK = null;
function deckHtml() {
  if (DECK === null) {
    DECK = fs.readFileSync(path.join(__dirname, '..', 'content', 'deck.html'), 'utf8');
  }
  return DECK;
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function timingSafeEq(a, b) {
  const A = Buffer.from(String(a)), B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

function validToken(token, secret) {
  if (!token || token.indexOf('.') < 0) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expect = b64url(crypto.createHmac('sha256', secret).update(payload).digest());
  if (!timingSafeEq(sig, expect)) return false;
  try {
    const json = Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const { exp } = JSON.parse(json);
    return typeof exp === 'number' && (Date.now() / 1000) < exp;
  } catch (e) { return false; }
}

module.exports = async function (context, req) {
  const secret = process.env.TOKEN_SECRET;
  if (!secret) { context.res = { status: 500, body: 'Server not configured.' }; return; }

  const token = (req.query && req.query.t) || (req.headers && req.headers['x-fm-token']) || '';
  if (!validToken(token, secret)) {
    context.res = {
      status: 401,
      headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
      body: 'Unauthorised. Please open the page and unlock with your licence key.'
    };
    return;
  }

  context.res = {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow'
    },
    body: deckHtml()
  };
};
