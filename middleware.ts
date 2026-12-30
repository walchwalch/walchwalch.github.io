// Öffnungen zählen, gemeinsame Zähl-Stelle für alle Apps, deren version.json hier liegt (Thomas, 26.12.2026; Muster: Repo murmeln, middleware.ts).
// Wirkt nur bei Vercel. GitHub Pages liefert dieselben Dateien weiter ohne Zählen aus – ältere App-Versionen fragen dort.
// +1 je Abruf der Update-Datei, getrennt nach App und iPhone/Android, je Tag (Wiener Zeit). Gespeichert wird nur die Summe:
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

export async function zaehle(name: string, env: any, jetzt = Date.now()): Promise<void> {
  try {
    await fetch(String(env.KV_REST_API_URL).replace(/\/$/, ''), {
      method: 'POST',
      signal: AbortSignal.timeout(2500),
      headers: { Authorization: 'Bearer ' + env.KV_REST_API_TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify(['HINCRBY', 'oeffnungen:' + tagWien(jetzt), name, 1]),
    });
  } catch (e) { /* zählt dann eben nicht mit */ }
}

export default function middleware(request: Request, context: { waitUntil: (p: Promise<unknown>) => void }): void {
  try {
    const env = (globalThis as any).process?.env || {};
    if (env.VERCEL_ENV !== 'production' || !env.KV_REST_API_URL || !env.KV_REST_API_TOKEN) return; // ohne Speicher: ausgeschaltet
    const name = zaehlerName(new URL(request.url).pathname);
    if (!name || request.method !== 'GET' || !HERKUNFT.includes(request.headers.get('origin') || '')) return;
    if (!erlaubt()) return;
    context.waitUntil(zaehle(name, env)); // läuft nach der Antwort weiter, die App wartet nicht darauf
  } catch (e) { /* nie den Update-Hinweis stören */ }
}
