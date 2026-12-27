# Öffnungen zählen – gemeinsame Stelle für alle Apps

- **Was:** Die Apps fragen beim Start eine kleine Update-Datei ab (`<app>/version.json`). Kommt die Frage bei `https://walch-apps.vercel.app` an, zählt `middleware.ts` +1 für den Tag, je App und iPhone/Android. Gespeichert wird nur die Summe. Dieselben Dateien liegen weiter bei GitHub Pages, dort zählt niemand.
- **Wo:** Vercel-Projekt `walch-apps` (dieses Repo, veröffentlicht bei jedem Push), Speicher `app-oeffnungen` (Upstash Redis, Frankfurt, Pay As You Go: 0,20 $ je 100.000 Zählungen, keine Grundgebühr; von Thomas am 27.12.2026 gewählt). Schlüssel nur in Vercel.
- **Wer liest:** `api/oeffnungen.js`, nur für den Ablauf „App-Dashboard Daten“ (GitHub-Ausweis).
- **Es sind Öffnungen, keine Nutzer.** Auch Start-Tests auf dem Mac zählen mit. Höchstens 120 Zählungen je Minute und Server-Instanz (Schutz vor nachgebauten Abrufen).
- **Neue App dazu:** (1) App-Teil wie bei Examen Civique (`apps/examen-civique/app.js`: `VURL`, `GURL`, Schalter „Compter les ouvertures“; `adresse.json`; `PrivacyInfo.xcprivacy`), (2) Datenschutzseite, (3) Apple „App-Datenschutz“: Produktinteraktion, Analyse, nicht verknüpft, kein Tracking, (4) Name in `APPS` in `middleware.ts`, (5) Name und Apple-Nummer in `tools/dashboard/oeffnungen.py`.
- **Test:** `node --experimental-strip-types tools/zaehler_test.mjs`
