# Pflicht-Update für mehrere Apps auf einmal: ruft für jede App aus pflicht_ziele.json das geprüfte Werkzeug pflicht_update.py auf.
# Ergebnis in GITHUB_OUTPUT: gesetzt=<Namen, die gerade erhöht wurden>, offen=<Zahl der Apps, deren neue Version noch nicht überall im Store ist>.
import json, os, subprocess, sys
Z = json.load(open(os.path.join(os.path.dirname(__file__), 'pflicht_ziele.json'), encoding='utf-8')); gesetzt, offen = [], []
for slug, a in Z.items():
    env = {**os.environ, 'APP_ID': a['id'], 'APP_DATEI': slug + '/version.json', 'APP_LAENDER': 'at'}; env.pop('GITHUB_OUTPUT', None)
    r = subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'pflicht_update.py'), a['ziel']], env=env, capture_output=True, text=True)
    t = r.stdout.strip(); print(slug, '|', t.replace('\n', ' | ') or r.stderr.strip()[-200:])
    if 'GESETZT' in t:
        gesetzt.append(slug); d = os.path.join(slug, 'index.html')
        if a.get('seite'):  # neue Zahlen auf der Support-Seite erst, wenn die neue Version wirklich im Store ist
            h = open(d, encoding='utf-8').read()
            for alt, neu in a['seite']: h = h.replace(alt, neu)
            open(d, 'w', encoding='utf-8').write(h)
    elif 'schon gesetzt' not in t: offen.append(slug)
print('gerade erhöht:', gesetzt or '–', '· noch offen:', offen or '–')
if os.environ.get('GITHUB_OUTPUT'): open(os.environ['GITHUB_OUTPUT'], 'a').write(f'gesetzt={" ".join(gesetzt)}\noffen={len(offen)}\n')
