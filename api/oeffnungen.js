const crypto = require('crypto');
// Gibt die Öffnungen und die ungefähre Zahl der Geräte („Leute“) der letzten Tage aus, alle Apps aus dem gemeinsamen Speicher „app-oeffnungen“ – nur für den Ablauf „App-Dashboard Daten“ auf GitHub.
// Kein Passwort: GitHub stellt dem Ablauf einen kurzlebigen, signierten Ausweis aus (OIDC). Gleiches Vorgehen wie calorama/server/api/zahlen.js. Gleiche Datei: Repo murmeln, api/oeffnungen.js.
const ISS = 'https://token.actions.githubusercontent.com', AUD = 'apps-oeffnungen';
const REPO = 'walchwalch/zentralmatura-mathe-geloest', REF = 'refs/heads/main', TAGE = 14;

let keys = null, keysAt = 0;
async function jwk(kid) {
  const finde = () => (keys || []).find(k => k.kid === kid);
  if (finde() && Date.now() - keysAt < 3600e3) return finde();
  if (Date.now() - keysAt > 60e3) {
    const r = await fetch(ISS + '/.well-known/jwks', { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('jwks ' + r.status);
    keys = (await r.json()).keys; keysAt = Date.now();
  }
  return finde();
}
async function ausweisOk(token) {
  const teile = String(token || '').split('.'); if (teile.length !== 3 || token.length > 8000) return false;
  const lies = s => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  let kopf, c; try { kopf = lies(teile[0]); c = lies(teile[1]); } catch (e) { return false; }
  const now = Date.now() / 1000;
  if (!kopf || !c || kopf.alg !== 'RS256' || c.iss !== ISS || c.aud !== AUD || c.repository !== REPO || c.ref !== REF) return false;
  if (!(c.exp > now - 30) || !(c.nbf === undefined || c.nbf < now + 60)) return false;
  const k = await jwk(kopf.kid); if (!k || k.kty !== 'RSA') return false;
  return crypto.verify('RSA-SHA256', Buffer.from(teile[0] + '.' + teile[1]), crypto.createPublicKey({ key: k, format: 'jwk' }), Buffer.from(teile[2], 'base64url'));
}
const tagWien = ms => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna' }).format(new Date(ms));

async function lesen(env, jetzt = Date.now()) {
  const tage = []; for (let i = 0; i < TAGE; i++) { const t = tagWien(jetzt - i * 864e5); if (!tage.includes(t)) tage.push(t); }
  const r = await fetch(String(env.KV_REST_API_URL).replace(/\/$/, '') + '/pipeline', { method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { Authorization: 'Bearer ' + env.KV_REST_API_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(['oeffnungen:', 'leute:'].flatMap(w => tage.map(t => ['HGETALL', w + t]))) });
  if (!r.ok) throw new Error('speicher ' + r.status);
  const out = { tage: {}, leute: {} };
  (await r.json()).forEach((z, i) => { const a = (z && z.result) || [], o = {}; for (let j = 0; j + 1 < a.length; j += 2) o[a[j]] = Number(a[j + 1]) || 0; if (Object.keys(o).length) out[i < tage.length ? 'tage' : 'leute'][tage[i % tage.length]] = o; });
  return out; // tage = Öffnungen, leute = ungefähre Zahl der Geräte. Tage ohne Zahl fehlen absichtlich (keine 0 vortäuschen)
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  let ok = false;
  try { ok = await ausweisOk(String(req.headers.authorization || '').replace(/^Bearer /, '')); } catch (e) { return res.status(503).json({ error: 'ausweis' }); }
  if (!ok) return res.status(401).json({ error: 'ausweis' });
  if (!process.env.KV_REST_API_URL) return res.status(503).json({ error: 'kein speicher' });
  try { return res.status(200).json(await lesen(process.env)); } catch (e) { console.error('oeffnungen', e && e.message); return res.status(500).json({ error: 'speicher' }); }
};
module.exports._test = { lesen };
