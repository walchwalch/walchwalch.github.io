// Prüft die gemeinsame Zähl-Stelle mit einem nachgestellten Speicher: node --experimental-strip-types tools/zaehler_test.mjs
import http from 'node:http'; import assert from 'node:assert'; import fs from 'node:fs';
import { createRequire } from 'node:module';
import mw, { zaehle, netz, zaehlerName, config, APPS, erlaubt, JE_MINUTE } from '../middleware.ts';
const mem = {}, log = []; let art = 'ok';
const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { log.push({ kopf: q.headers, body: b }); if (art === 'kaputt') { r.statusCode = 500; return r.end('x'); } if (art === 'haengt') return; r.end(JSON.stringify(JSON.parse(b).map(lauf))); }); }).listen(0);
const { lesen } = createRequire(import.meta.url)('../api/oeffnungen.js')._test;
const lauf = c => { const h = mem[c[1]] = mem[c[1]] || {};
  if (c[0] === 'HINCRBY') return { result: h[c[2]] = (h[c[2]] || 0) + c[3] };
  if (c[0] === 'SET') { if ('w' in h) return { result: null }; h.w = c[2]; h.weg = c[5]; return { result: 'OK' }; }
  if (c[0] === 'GET') return { result: h.w ?? null };
  if (c[0] === 'EVAL') { const [, , , hilfe, summe, code, weg, name] = c, s = mem[hilfe] = mem[hilfe] || { codes: new Set() }; s.codes.add(code); s.weg = weg; (mem[summe] = mem[summe] || {})[name] = s.codes.size; delete mem[c[1]]; return { result: 1 }; }
  return { result: Object.entries(h).flat().map(String) }; };
await new Promise(r => srv.on('listening', r));
const an = { VERCEL_ENV: 'production', KV_REST_API_URL: `http://127.0.0.1:${srv.address().port}/`, KV_REST_API_TOKEN: 'geheim' };
const setz = e => { for (const k in an) delete process.env[k]; Object.assign(process.env, e); };
const ruf = async (pfad, o = {}) => { const w = []; const v = mw(new Request('https://zaehler.example' + pfad, { method: o.m || 'GET', headers: { ...(o.origin === null ? {} : { origin: o.origin || 'capacitor://localhost' }), 'user-agent': o.ua ?? 'iPhone geheim', 'x-real-ip': o.ip || '203.0.113.7', 'x-forwarded-for': '203.0.113.7' } }), { waitUntil: p => w.push(p) }); assert.equal(v, undefined, 'Antwort darf nie verändert werden'); await Promise.all(w); return w.length; };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('OK ', name); }; setz(an);
await t('iPhone zählt je Abruf', async () => { assert.equal(await ruf('/examen-civique/version.json?t=1'), 1); assert.equal(await ruf('/examen-civique/version.json?t=2'), 1); });
await t('Android zählt getrennt', async () => assert.equal(await ruf('/examen-civique/version-android.json', { origin: 'https://localhost' }), 1));
await t('Browser, fremde Seiten und HEAD zählen nicht', async () => { assert.equal(await ruf('/examen-civique/version.json', { origin: null }), 0); assert.equal(await ruf('/examen-civique/version.json', { origin: 'https://example.com' }), 0); assert.equal(await ruf('/examen-civique/version.json', { m: 'HEAD' }), 0); });
await t('Apps ohne angepassten Datenschutztext zählen nicht', async () => { for (const p of ['/lap-koch/version.json', '/version.json', '/x/examen-civique/version.json', '/examen-civique/index.html', '/__proto__/version.json']) assert.equal(await ruf(p), 0, p); });
await t('jede eingetragene App hat hier eine Update-Datei und nennt den Zähler im Datenschutztext', async () => { for (const a of APPS) { const u = f => new URL('../' + a + '/' + f, import.meta.url); assert(fs.existsSync(u('version.json')), a); const d = fs.readFileSync(u('datenschutz.html'), 'utf8'); assert(/Vercel/.test(d) && /Upstash/.test(d) && /täglich|jeden Tag neu|renouvelée chaque jour/.test(d), a + '/datenschutz.html muss den Zähler und die ungefähre Zahl der Geräte nennen'); } });
await t('Marble Rumble nennt die Zahl der Geräte (der Zähler dazu liegt im Repo murmeln)', async () => { const d = fs.readFileSync(new URL('../marble-rumble/datenschutz.html', import.meta.url), 'utf8'); assert(/Ungefähre Zahl der Geräte/.test(d) && /Approximate number of devices/.test(d)); });
await t('Speicher bekommt weder IP noch Gerät noch Herkunft', async () => { assert(!/203\.0\.113|iPhone geheim|capacitor:/.test(JSON.stringify(log))); assert.match(log[0].body, /^\[\["HINCRBY","oeffnungen:\d{4}-\d\d-\d\d","examen-civique-ios",1\],\["SET","leute-zufall:\d{4}-\d\d-\d\d","[0-9a-f]{64}","NX","EXAT",\d+\],\["GET","leute-zufall:\d{4}-\d\d-\d\d"\]\]$/); });
await t('Leute: mehrmals öffnen zählt einmal, anderes Handy, Netz, App und System zählen extra', async () => {
  const iph = 'Mozilla/5.0 (iPhone; iPhone OS 26_2)', heute = Object.keys(mem).find(k => k.startsWith('oeffnungen:')).slice(11), L = () => mem['leute:' + heute] || {};
  for (const k of Object.keys(mem)) if (k.startsWith('leute')) delete mem[k];
  const z = (ip, ua = iph, pfad = '/examen-civique/version.json') => ruf(pfad, { ip, ua, origin: pfad.includes('android') ? 'https://localhost' : undefined });
  await z('203.0.113.7'); await z('203.0.113.7'); await z('203.0.113.7'); assert.equal(L()['examen-civique-ios'], 1);
  await z('203.0.113.7', iph.replace('26_2', '18_7')); await z('198.51.100.9'); assert.equal(L()['examen-civique-ios'], 3);
  await z('2001:db8:1:2:aaaa::1'); await z('2001:0DB8:0001:0002:bbbb:cccc:dddd:eeee'); assert.equal(L()['examen-civique-ios'], 4, 'IPv6: nur der vordere Teil zählt');
  await z('203.0.113.7', 'Android 15', '/examen-civique/version-android.json'); assert.equal(L()['examen-civique-android'], 1); assert.equal(L()['examen-civique-ios'], 4);
  await z('203.0.113.7', ''); assert.equal(L()['examen-civique-ios'], 4, 'ohne Geräteangabe nur Öffnung'); });
await t('Leute: jeden Tag neuer Zufallswert, Zählhilfe und Zufallswert laufen zwei Stunden nach Mitternacht ab', async () => {
  for (const [ms, weg] of [['2026-12-31T10:00:00Z', '2027-01-01T01:00:00Z'], ['2026-12-31T23:30:00Z', '2027-01-02T01:00:00Z'], ['2027-07-01T12:00:00Z', '2027-07-02T00:00:00Z']]) { await zaehle('y', an, Date.parse(ms), 'gleiches|handy'); const tag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna' }).format(new Date(ms)); for (const k of ['leute-zufall:' + tag, 'leute-hilfe:' + tag + ':y']) assert.equal(mem[k].weg, Date.parse(weg) / 1000, k); assert.equal(mem['leute:' + tag].y, 1); }
  const c = ['2026-12-31', '2027-01-01', '2027-07-01'].map(d => [...mem['leute-hilfe:' + d + ':y'].codes][0]); assert.equal(new Set(c).size, 3, 'dasselbe Handy hat jeden Tag einen anderen Code'); assert.match(c[0], /^[0-9a-f]{64}$/); });
await t('IP-Adressen kürzen', async () => { assert.equal(netz('::ffff:203.0.113.7'), '203.0.113.7'); assert.equal(netz('2001:db8::1'), '2001:db8:0:0'); assert.equal(netz('fe80::1:2:3:4:5'), 'fe80:0:0:1'); assert.equal(netz('quatsch'), ''); assert.equal(netz(''), ''); });
await t('Auslesen: Öffnungen und Leute getrennt', async () => { const z = await lesen(an), h = Object.keys(z.tage)[0]; assert.equal(z.leute[h]['examen-civique-ios'], 4); assert(z.tage[h]['examen-civique-ios'] > 4); });
await t('Tageswechsel nach Wiener Zeit', async () => { await zaehle('x', an, Date.parse('2026-12-31T23:30:00Z')); await zaehle('x', an, Date.parse('2027-07-01T22:30:00Z')); assert(mem['oeffnungen:2027-01-01'].x === 1 && mem['oeffnungen:2027-07-02'].x === 1); });
await t('Speicher kaputt oder hängt: kein Fehler, bricht nach 2,5 s ab', async () => { art = 'kaputt'; assert.equal(await ruf('/examen-civique/version.json'), 1); art = 'haengt'; const a = Date.now(); await ruf('/examen-civique/version.json'); assert(Date.now() - a < 4000); art = 'ok'; });
await t('Massen-Abrufe: höchstens ' + JE_MINUTE + ' Zählungen je Minute, danach geht es weiter', async () => { const m = 9e12; let k = 0; for (let i = 0; i < 1000; i++) if (erlaubt(m)) k++; assert.equal(k, JE_MINUTE); assert(erlaubt(m + 60000)); });
await t('ohne Speicher oder in der Vorschau: aus', async () => { setz({ VERCEL_ENV: 'production' }); assert.equal(await ruf('/examen-civique/version.json'), 0); setz({ ...an, VERCEL_ENV: 'preview' }); assert.equal(await ruf('/examen-civique/version.json'), 0); });
await t('Adress-Muster und Name', async () => { assert.deepEqual(config.matcher, ['/:app/version.json', '/:app/version-android.json']); assert.equal(zaehlerName('/examen-civique/version-android.json'), 'examen-civique-android'); });
srv.closeAllConnections(); srv.close(); console.log(`${n} von 16 Prüfungen OK`);
