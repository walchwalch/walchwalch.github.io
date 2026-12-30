// Kontaktformular der Hilfeseiten (Thomas, 30.12.2026). POST: Nachricht in den Zwischenspeicher legen.
// GET und DELETE: nur für den Ablauf „Kontaktformular“ im privaten Repo; er holt die Nachrichten ab, legt sie Thomas hin und leert den Speicher.
// Gespeichert werden nur App, Sprache, Nachricht, Antwort-Weg und Zeit. Keine IP-Adresse, keine Gerätedaten, nie Inhalte ins Protokoll.
// Gegen Überfluten merkt sich nur der Arbeitsspeicher bis zu 10 Minuten einen gesalzenen Prüfwert der IP-Adresse (steht so in der Datenschutzerklärung).
const crypto = require('crypto');
const { ausweisOk } = require('./_ausweis.js');
const HER = ['https://walchwalch.github.io', 'https://walch-apps.vercel.app'], LISTE = 'kontakt', JE_STUNDE = 60, VOLL = 200, TAGE = 30;
// Nur Apps, deren Hilfeseite das Formular hat – sonst könnten Fremde den Betreff der Mail an Thomas frei erfinden. Neue App hier eintragen.
const APPS = ['fahrradgroesse'];
// Bremse vor dem Speicher: je Absender 4 Nachrichten in 10 Minuten, je Server-Instanz 30 Anfragen in der Minute
const JE_ABSENDER = 4, FENSTER = 6e5, JE_MINUTE = 30, SALZ = crypto.randomBytes(16); let wer = new Map(), minute = 0, inMinute = 0;
function gebremst(ip, jetzt = Date.now()) {
  const m = Math.floor(jetzt / 6e4); if (m !== minute) { minute = m; inMinute = 0; for (const [k, l] of wer) { const r = l.filter(t => jetzt - t < FENSTER); if (r.length) wer.set(k, r); else wer.delete(k); } }
  const k = crypto.createHmac('sha256', SALZ).update(String(ip || '?')).digest('base64').slice(0, 16), l = (wer.get(k) || []).filter(t => jetzt - t < FENSTER);
  if (l.length >= JE_ABSENDER) return true; // zuerst der Absender: Seine abgewiesenen Versuche verbrauchen nicht die Minute der anderen
  if (++inMinute > JE_MINUTE) return true;
  l.push(jetzt); wer.set(k, l); return false;
}

async function redis(befehle, env) {
  const r = await fetch(String(env.KV_REST_API_URL).replace(/\/$/, '') + '/pipeline', { method: 'POST', signal: AbortSignal.timeout(6000),
    headers: { Authorization: 'Bearer ' + env.KV_REST_API_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(befehle) });
  if (!r.ok) throw new Error('speicher ' + r.status);
  const a = await r.json(); if (a.some(x => x && x.error)) throw new Error('speicher befehl');
  return a.map(x => x.result);
}
const sauber = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max).replace(/\p{Surrogate}/gu, '\ufffd'); // halbe Emoji-Zeichen würde GitHub ablehnen
// Gibt die geprüfte Nachricht zurück, 'spam' für Automaten, null bei fehlenden Angaben
function pruefe(b, jetzt = Date.now()) {
  if (!b || typeof b !== 'object') return null;
  if (b.firma || !(Number(b.dauer) >= 2500)) return 'spam'; // verstecktes Feld ausgefüllt oder schneller abgeschickt, als ein Mensch tippt
  const app = String(b.app || ''), sprache = String(b.sprache || ''), text = sauber(b.text, 4000), antwort = sauber(b.antwort, 160).replace(/\n/g, ' ');
  if (!APPS.includes(app) || !/^[a-z]{2}$/.test(sprache) || text.length < 3) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(antwort) && !/^\+?[\d\s()/.-]{6,30}$/.test(antwort)) return null;
  return { app, sprache, text, antwort, zeit: new Date(jetzt).toISOString().slice(0, 16) + 'Z' };
}

module.exports = async function handler(req, res) {
  const her = String(req.headers.origin || ''), env = process.env;
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('Vary', 'Origin');
  if (HER.includes(her)) { res.setHeader('Access-Control-Allow-Origin', her); res.setHeader('Access-Control-Allow-Methods', 'POST'); res.setHeader('Access-Control-Allow-Headers', 'content-type'); }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!env.KV_REST_API_URL || !env.KV_REST_API_TOKEN) return res.status(503).json({ error: 'kein speicher' });
  try {
    if (req.method === 'POST') {
      if (!HER.includes(her)) return res.status(403).json({ error: 'herkunft' });
      let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
      const n = pruefe(b);
      if (n === 'spam') return res.status(200).json({ ok: true }); // Automaten nichts verraten
      if (!n) return res.status(400).json({ error: 'angaben' });
      if (gebremst(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim())) return res.status(429).json({ error: 'viele' });
      const stunde = 'kontakt:stunde:' + new Date().toISOString().slice(0, 13), [zahl, , liegt] = await redis([['INCR', stunde], ['EXPIRE', stunde, 7200], ['LLEN', LISTE]], env);
      if (zahl > JE_STUNDE || liegt >= VOLL) return res.status(429).json({ error: 'viele' });
      await redis([['RPUSH', LISTE, JSON.stringify(n)], ['EXPIRE', LISTE, TAGE * 86400]], env);
      return res.status(200).json({ ok: true });
    }
    if (req.method !== 'GET' && req.method !== 'DELETE') return res.status(405).json({ error: 'method' });
    if (!await ausweisOk(String(req.headers.authorization || '').replace(/^Bearer /, ''), 'apps-kontakt')) return res.status(401).json({ error: 'ausweis' });
    if (req.method === 'GET') return res.status(200).json({ nachrichten: (await redis([['LRANGE', LISTE, 0, 19]], env))[0].map(s => { try { return JSON.parse(s); } catch (e) { return null; } }) });
    const weg = Number((req.query || {}).n); if (!Number.isInteger(weg) || weg < 1 || weg > 20) return res.status(400).json({ error: 'n' });
    await redis([['LTRIM', LISTE, weg, -1]], env); // vorne stehen die abgeholten, neue kommen hinten dazu
    return res.status(200).json({ ok: true });
  } catch (e) { console.error('kontakt', e && e.message); return res.status(500).json({ error: 'speicher' }); }
};
module.exports._test = { pruefe, gebremst, leeren: () => { wer = new Map(); minute = inMinute = 0; } };
