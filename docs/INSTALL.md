# Installation und Betrieb

## 1. Voraussetzungen

- **Backend:** Node.js 22.5 oder neuer (nutzt das eingebaute SQLite-Modul). Kein npm-Paket, kein Docker, kein externer Datenbankdienst nötig.
- **App:** Flutter 3.35 oder neuer, Android SDK (für APK/AAB), für iOS ein Mac mit Xcode.
- **Server:** ein kleiner Linux-Server (1 vCPU, 1 GB RAM genügen für den Start), HTTPS über einen Reverse Proxy.

## 2. Backend installieren

```bash
cd server
export ADMIN_EMAIL="admin@deine-domain.de"
export ADMIN_PASSWORD="mindestens-10-zeichen"
export PORT=8787
export HOST=127.0.0.1          # hinter Reverse Proxy; für Tests 0.0.0.0
export DATA_DIR=/var/lib/halalmap
npm start
```

Beim ersten Start entstehen Datenbank (`halalmap.db`), Upload-Ordner und – falls die Datenbank leer ist – Kategorien, 30 Städte, das Admin-Konto und 15 Demo-Standorte.

| Umgebungsvariable | Bedeutung |
| --- | --- |
| `PORT`, `HOST` | Adresse des Servers (Standard `8787`, `127.0.0.1`) |
| `DATA_DIR` | Ordner für Datenbank und Bilder (Standard `server/data`) |
| `DB_PATH` | alternativer Pfad zur SQLite-Datei |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Konto, das beim ersten Start angelegt wird |
| `SEED_DEMO=0` | keine Demo-Standorte anlegen |
| `LOG_REQUESTS=1` | eine Zeile pro Anfrage protokollieren |

Passwort ändern: im Admin-Panel unter **Einstellungen → Eigenes Passwort ändern** (mindestens 10 Zeichen).

## 3. Reverse Proxy (HTTPS)

Caddy-Beispiel (`/etc/caddy/Caddyfile`):

```
api.deine-domain.de {
    reverse_proxy 127.0.0.1:8787
}
```

Caddy besorgt das TLS-Zertifikat automatisch. Mit nginx entsprechend `proxy_pass http://127.0.0.1:8787;` und `X-Forwarded-Proto` weiterreichen. Der Server setzt das Session-Cookie dann automatisch auf `Secure`.

## 4. Als Dienst starten (systemd)

```ini
# /etc/systemd/system/halalmap.service
[Unit]
Description=HalalMap Backend
After=network.target

[Service]
WorkingDirectory=/opt/halalmap/server
Environment=PORT=8787
Environment=HOST=127.0.0.1
Environment=DATA_DIR=/var/lib/halalmap
Environment=ADMIN_EMAIL=admin@deine-domain.de
ExecStart=/usr/bin/node src/server.js
Restart=always
User=halalmap

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now halalmap
```

## 5. App bauen

```bash
cd app
flutter pub get
flutter build apk --release          # build/app/outputs/flutter-apk/app-release.apk
flutter build appbundle --release    # build/app/outputs/bundle/release/app-release.aab
```

In der App unter **Einstellungen → Server-Adresse** die API eintragen, z. B. `https://api.deine-domain.de`. Bleibt das Feld leer, zeigt die App die mitgelieferten Demo-Daten.

Vor einem Release: `version:` in `app/pubspec.yaml` erhöhen (`1.0.1+2`).

## 6. Erste Schritte im Admin-Panel

1. **Einstellungen**: App-Name, Kontakt, Impressum und Datenschutzerklärung ausfüllen (die mitgelieferten Texte sind Entwürfe).
2. **Städte**: Startstädte prüfen oder ergänzen.
3. **Standorte**: echte Standorte anlegen, Bilder hochladen, Öffnungszeiten eintragen, Zertifikat hinterlegen.
4. **Prüfen & freigeben** mit Notiz – erst danach erscheint der Standort in der App.
5. **Benutzer**: Konten für Mitarbeiter mit Rolle Redakteur (pflegen) oder Nur-Leser (nur ansehen) anlegen.

## 7. Sicherung

- Admin-Panel → **Einstellungen → Sicherung herunterladen** (JSON mit allen Daten außer Bilddateien).
- Zusätzlich den Ordner `DATA_DIR` sichern (enthält `halalmap.db` und `uploads/`). Ein `cp` im laufenden Betrieb reicht bei SQLite nur mit `sqlite3 halalmap.db ".backup"` sauber; einfacher ist ein tägliches `tar` im Wartungsfenster.
- Wiederherstellung: JSON-Datei unter Einstellungen einspielen oder Datenbankdatei zurückkopieren.
