# Hebt calorama/version.json auf die Zielversion, sobald sie im App Store wirklich überall zu haben ist.
# Vorher ändert es nichts: Eine zu frühe Mindestversion würde alle Nutzer aussperren, ohne dass sie aktualisieren können.
# Aufruf: python3 tools/pflicht_update.py <Zielversion>   (Lauf: .github/workflows/calorama-pflicht-update.yml)
# Andere App: APP_ID, APP_DATEI und APP_LAENDER als Umgebung mitgeben (Muster: examen-civique-pflicht-update.yml). Ohne Angabe gilt Calorama.
import json, os, sys, time, urllib.request
from datetime import datetime, timezone
ZIEL, APP, DATEI = sys.argv[1], os.environ.get('APP_ID', '6840788393'), os.environ.get('APP_DATEI', 'calorama/version.json')
LAENDER, WARTEN_H = os.environ.get('APP_LAENDER', 'at de ch us gb fr es jp br').split(), 2
z = lambda v: [int(x) for x in v.split('.')]

def store(land):
    u = f'https://itunes.apple.com/lookup?id={APP}&country={land}&t={int(time.time())}'
    if os.environ.get('TEST_STORE'): return json.loads(os.environ['TEST_STORE']).get(land)  # nur für den Test
    with urllib.request.urlopen(u, timeout=30) as r: d = json.load(r)
    return d['results'][0] if d.get('resultCount') else None

def main():
    j = json.load(open(DATEI, encoding='utf-8'))
    if z(j['minVersion']) >= z(ZIEL): print('schon gesetzt:', j); return 'fertig'
    offen = []
    for l in LAENDER:
        a = store(l)
        if not a: print(l, 'keine Antwort vom Store'); offen.append(l); continue
        alt = (datetime.now(timezone.utc) - datetime.fromisoformat(a['currentVersionReleaseDate'].replace('Z', '+00:00'))).total_seconds() / 3600
        print(l, a['version'], f'seit {alt:.1f} h')
        if z(a['version']) < z(ZIEL) or alt < WARTEN_H: offen.append(l)
    if offen: print('noch nicht überall da (' + ', '.join(offen) + ') – nichts geändert'); return 'warten'
    j['minVersionAndroid'] = j.get('minVersionAndroid', j['minVersion'])  # Android hat eigene Versionen: dort nichts sperren
    j['minVersion'] = j['latest'] = ZIEL
    open(DATEI, 'w', encoding='utf-8').write(json.dumps(j) + '\n'); print('GESETZT', j); return 'gesetzt'

e = main()
if os.environ.get('GITHUB_OUTPUT'): open(os.environ['GITHUB_OUTPUT'], 'a').write('ergebnis=' + e + '\n')
