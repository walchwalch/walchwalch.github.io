const crypto = require('crypto');
// Prüft den kurzlebigen, signierten Ausweis (OIDC), den GitHub nur unserem Ablauf im privaten Repo ausstellt. Kein Passwort nötig.
// Gleiches Vorgehen wie api/oeffnungen.js; Dateien mit _ am Anfang sind bei Vercel keine eigene Adresse.
const ISS = 'https://token.actions.githubusercontent.com', REPO = 'walchwalch/zentralmatura-mathe-geloest', REF = 'refs/heads/main';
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
async function ausweisOk(token, aud) {
  const teile = String(token || '').split('.'); if (teile.length !== 3 || token.length > 8000) return false;
  const lies = s => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  let kopf, c; try { kopf = lies(teile[0]); c = lies(teile[1]); } catch (e) { return false; }
  const now = Date.now() / 1000;
  if (!kopf || !c || kopf.alg !== 'RS256' || c.iss !== ISS || c.aud !== aud || c.repository !== REPO || c.ref !== REF) return false;
  if (!(c.exp > now - 30) || !(c.nbf === undefined || c.nbf < now + 60)) return false;
  const k = await jwk(kopf.kid); if (!k || k.kty !== 'RSA') return false;
  return crypto.verify('RSA-SHA256', Buffer.from(teile[0] + '.' + teile[1]), crypto.createPublicKey({ key: k, format: 'jwk' }), Buffer.from(teile[2], 'base64url'));
}
module.exports = { ausweisOk };
