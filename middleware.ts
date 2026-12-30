// Öffnungen zählen, gemeinsame Zähl-Stelle für alle Apps, deren version.json hier liegt (Thomas, 26.12.2026; Muster: Repo murmeln, middleware.ts).
// Wirkt nur bei Vercel. GitHub Pages liefert dieselben Dateien weiter ohne Zählen aus – ältere App-Versionen fragen dort.
// +1 je Abruf der Update-Datei, getrennt nach App und iPhone/Android, je Tag (Wiener Zeit). Dauerhaft gespeichert werden nur Tagessummen:
// keine IP-Adresse, keine Kennung, kein Gerätetyp, keine Uhrzeit – und die App schickt nichts zusätzlich mit (§ 165 Abs. 3 TKG 2021).
// Wichtigste Regel: Der Update-Hinweis geht vor. Fehlt der Speicher oder hakt er, wird die Datei trotzdem ganz normal ausgeliefert.
export const config = { matcher: ['/:app/version.json', '/:app/version-android.json'] };

// Nur Apps, deren Datenschutztext und Store-Angaben den Zähler schon nennen. Neue App: erst Texte und Angaben ändern, dann hier eintragen.
export const APPS = ['examen-civique', 'deutsch-matura', 'zentralmatura-mathe', 'staatsbuergerschaftstest', 'jagdpruefung', 'lap-elektrotechnik', 'lap-metalltechnik', 'lap-installateur', 'ruhig-einparken', 'fachbewilligung-pflanzenschutz', 'fahrradgroesse', 'facharbeiter-landwirtschaft'];
// So melden sich nur die Apps selbst (iPhone, Android). Browser, Suchmaschinen und Prüf-Abläufe (HEAD) zählen nicht.
const HERKUNFT = ['capacitor://localhost', 'https://localhost'];

const tagWien = (ms: number) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna' }).format(new Date(ms));

export function zaehlerName(pfad: string): string | null {
  const m = /^\/([a-z0-9-]{2,40})\/version(-android)?\.json$/.exec(pfad);
  return m && APPS.includes(m[1]) ? m[1] + (m[2] ? '-android' : '-ios') : null;
}

// Schutz vor nachgebauten Massen-Abrufen (falsche Zahlen, Kosten je Zählung): je Server-Instanz höchstens so viele Zählungen pro Minute.
// Die Datei selbst wird immer ausgeliefert. Reicht das einmal nicht mehr, hier erhöhen.
export const JE_MINUTE = 120;
let fenster = 0, imFenster = 0;
export function erlaubt(jetzt = Date.now()): boolean {
  const m = Math.floor(jetzt / 60000); if (m !== fenster) { fenster = m; imFenster = 0; }
  return ++imFenster <= JE_MINUTE;
}

// Leute (Thomas, 30.12.2026: „alles ja“): Zusätzlich zählt jedes Gerät je App und Tag ungefähr einmal, ohne App-Update.
// Aus IP-Adresse (IPv6: nur der vordere Teil), Geräteangaben, App-Name und einem täglich neuen Zufallswert entsteht hier ein Code.
// IP-Adresse und Code werden nie gespeichert: Der Code fließt nur in eine Zählhilfe (HyperLogLog), aus der man nur die Anzahl ablesen kann.
// Zufallswert und Zählhilfe löscht der Speicher zwei Stunden nach Mitternacht, übrig bleibt nur die Tagessumme. So steht es in allen Datenschutztexten:
// hier nichts ändern, ohne die Texte mitzuziehen. Grenzen: WLAN und Mobilnetz zählen als zwei, gleiche Handys im selben Netz als eines.
export function netz(ip: string): string {
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(ip); if (v4) return v4[1];
  if (!ip.includes(':')) return '';
  const [vorn, hinten] = ip.toLowerCase().split('::'), a = vorn ? vorn.split(':') : [], b = hinten ? hinten.split(':') : [];
  const voll = hinten === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return voll.slice(0, 4).map(x => (parseInt(x, 16) || 0).toString(16)).join(':');
}
export function wer(h: Headers): string {
  const ip = netz((h.get('x-real-ip') || (h.get('x-forwarded-for') || '').split(',')[0]).trim()), geraet = h.get('user-agent') || '';
  return ip && geraet ? ip + '|' + geraet : '';
}
const hex = (b: Uint8Array) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
function loeschen(ms: number): number { // zwei Stunden nach der nächsten Mitternacht in Wien
  const [s, m, z] = new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(ms)).split(':').map(Number);
  return Math.floor(ms / 1000) + 86400 - (s * 3600 + m * 60 + z) + 7200;
}
async function speicher(env: any, befehle: unknown[][]): Promise<any[]> {
  const r = await fetch(String(env.KV_REST_API_URL).replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    signal: AbortSignal.timeout(2500),
    headers: { Authorization: 'Bearer ' + env.KV_REST_API_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(befehle),
  });
  if (!r.ok) throw new Error('speicher ' + r.status);
  return r.json();
}
// Alles in einem Schritt, damit zwei gleichzeitige Abrufe die Summe nicht zurücksetzen
const LEUTE = "redis.call('PFADD',KEYS[1],ARGV[1]) redis.call('EXPIREAT',KEYS[1],ARGV[2]) return redis.call('HSET',KEYS[2],ARGV[3],redis.call('PFCOUNT',KEYS[1]))";

export async function zaehle(name: string, env: any, jetzt = Date.now(), person = ''): Promise<void> {
  try {
    const tag = tagWien(jetzt), weg = loeschen(jetzt), zufall = 'leute-zufall:' + tag;
    const a = await speicher(env, [['HINCRBY', 'oeffnungen:' + tag, name, 1],
      ...(person ? [['SET', zufall, hex(crypto.getRandomValues(new Uint8Array(32))), 'NX', 'EXAT', weg], ['GET', zufall]] : [])]);
    const salz = person && a[2] && a[2].result; if (!salz) return;
    const code = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salz + '|' + name + '|' + person))));
    const b = await speicher(env, [['EVAL', LEUTE, 2, 'leute-hilfe:' + tag + ':' + name, 'leute:' + tag, code, weg, name]]);
    if (b[0] && b[0].error) console.error('leute', b[0].error);
  } catch (e) { /* zählt dann eben nicht mit */ }
}

export default function middleware(request: Request, context: { waitUntil: (p: Promise<unknown>) => void }): void {
  try {
    const env = (globalThis as any).process?.env || {};
    if (env.VERCEL_ENV !== 'production' || !env.KV_REST_API_URL || !env.KV_REST_API_TOKEN) return; // ohne Speicher: ausgeschaltet
    const name = zaehlerName(new URL(request.url).pathname);
    if (!name || request.method !== 'GET' || !HERKUNFT.includes(request.headers.get('origin') || '')) return;
    if (!erlaubt()) return;
    context.waitUntil(zaehle(name, env, Date.now(), wer(request.headers))); // läuft nach der Antwort weiter, die App wartet nicht darauf
  } catch (e) { /* nie den Update-Hinweis stören */ }
}
