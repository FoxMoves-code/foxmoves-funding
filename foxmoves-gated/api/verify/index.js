// POST /api/verify  { license_key }
// Verifies a Gumroad licence key (secret stays server-side) and, on success,
// returns a short-lived HMAC token the /api/deck endpoint will accept.
const crypto = require('crypto');

const TOKEN_TTL_SECONDS = parseInt(process.env.TOKEN_TTL_SECONDS || '43200', 10); // default 12h
const MAX_USES = parseInt(process.env.MAX_USES || '0', 10);                        // 0 = no activation cap

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function signToken(secret) {
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const payload = b64url(JSON.stringify({ exp }));
  const sig = b64url(crypto.createHmac('sha256', secret).update(payload).digest());
  return { token: payload + '.' + sig, exp };
}

module.exports = async function (context, req) {
  const respond = (status, body) => {
    context.res = { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body };
  };

  const secret = process.env.TOKEN_SECRET;
  const productId = process.env.GUMROAD_PRODUCT_ID;
  const permalink = process.env.GUMROAD_PRODUCT_PERMALINK;
  if (!secret || (!productId && !permalink)) {
    return respond(500, { ok: false, reason: 'Server not configured.' });
  }

  const key = ((req.body && (req.body.license_key || req.body.licenseKey)) || '').toString().trim();
  if (!key) { return respond(400, { ok: false, reason: 'No licence key provided.' }); }

  let data;
  try {
    const params = new URLSearchParams();
    if (productId) params.set('product_id', productId);
    else params.set('product_permalink', permalink);
    params.set('license_key', key);
    params.set('increment_uses_count', MAX_USES > 0 ? 'true' : 'false');

    const r = await fetch('https://api.gumroad.com/v2/licenses/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });
    data = await r.json();
  } catch (e) {
    context.log('Gumroad verify failed:', e && e.message);
    return respond(502, { ok: false, reason: 'Could not reach the licence service. Please try again.' });
  }

  if (!data || data.success !== true) {
    return respond(200, { ok: false, reason: 'That licence key was not recognised.' });
  }

  const p = data.purchase || {};
  if (p.refunded)                   return respond(200, { ok: false, reason: 'This purchase was refunded, so access is closed.' });
  if (p.chargebacked)               return respond(200, { ok: false, reason: 'This purchase is disputed, so access is closed.' });
  if (p.subscription_cancelled_at)  return respond(200, { ok: false, reason: 'This subscription has ended.' });
  if (MAX_USES > 0 && typeof data.uses === 'number' && data.uses > MAX_USES) {
    return respond(200, { ok: false, reason: 'This licence key has been activated too many times. Please contact support.' });
  }

  const { token, exp } = signToken(secret);
  return respond(200, { ok: true, token, exp });
};
