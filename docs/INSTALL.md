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

Die Server-Adresse wird beim Build festgelegt, nicht in der App:

```bash
cd app
flutter pub get
flutter build apk --release --dart-define=API_BASE_URL=https://api.deine-domain.de
flutter build appbundle --release --dart-define=API_BASE_URL=https://api.deine-domain.de
```

Ohne `API_BASE_URL` zeigt die App nur die mitgelieferten Demo-Daten. In GitHub Actions kommt der Wert aus der Repository-Variable `API_BASE_URL` (Settings → Secrets and variables → Actions → Variables); der Release-Build bricht ohne sie ab.

Für Google Play muss das AAB mit dem eigenen Upload-Schlüssel signiert sein. Dafür `app/android/key.properties` anlegen (nicht einchecken):

```
storePassword=…
keyPassword=…
keyAlias=upload
storeFile=upload-keystore.jks
```

`storeFile` ist relativ zu `app/android/app/`. Ohne diese Datei wird mit dem Debug-Schlüssel signiert, und Google Play lehnt das AAB ab. In der CI wird die Datei aus den Secrets `ANDROID_KEYSTORE_*` erzeugt.

Nur zum Testen gegen einen anderen Server: mit `--dart-define=DEV_SERVER_OVERRIDE=true` bauen, dann ist unter **Einstellungen → Server-Adresse** ein eigenes Feld sichtbar.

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
