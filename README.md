# HalalMap

Geprüfte Halal-Restaurants, Imbisse, Metzgereien, Bäckereien und Lebensmittelgeschäfte auf einer Karte – Flutter-App (Android/iOS) plus eigenes Admin-Panel und Backend.

**Version 1.0.0 · Stufe 1** (Stand 11.12.2026)

## Was in Stufe 1 fertig ist

| Bereich | Umfang |
| --- | --- |
| Backend | Node.js 22, keine externen npm-Pakete, SQLite über `node:sqlite`, REST-API, Session-Login, Rollen, CSRF-Schutz, Rate-Limit, Audit-Protokoll, JSON-Backup/Restore |
| Datenmodell | Standorte mit Prüfstatus (Prüfung ausstehend / geprüft / erneute Prüfung / deaktiviert), letzte und nächste Prüfung, interne Notizen, Zertifikatsangaben (öffentlich oder intern), Alkohol-/Schweinefleisch-Angaben, Öffnungszeiten pro Wochentag (auch über Mitternacht), Bilder und Logo, Kategorien, Küchenrichtung, Städte, Meldungen |
| Öffentliche API | nur **geprüfte und veröffentlichte** Standorte; Filter nach Kartenausschnitt, Radius, Stadt, Kategorie, Suche, geöffnet, zertifiziert, kein Alkohol, kein Schweinefleisch; Sortierung nach Entfernung oder Name |
| Admin-Panel | Browser-Oberfläche (PC, Tablet, Handy): Dashboard, Standorte mit Filtern und Sammelbearbeitung, Editor mit Karte (Pin per Klick, Adresssuche), Öffnungszeiten-Editor, Bild-Upload, Prüfstatus nur mit Pflichtnotiz, CSV-Import/Export, Duplikaterkennung, Prüfliste, Meldungen, Kategorien, Städte, Benutzer und Rollen, Protokoll, Einstellungen, Backup |
| App | Karte als Startseite (flutter_map + OpenStreetMap, Anbieter austauschbar), Standort nach Zustimmung, Pins je Kategorie, Cluster, Schnellansicht, Detailseite, Suche und alle Filter, Favoriten lokal ohne Konto, Stadtwahl ohne Standortfreigabe, Deutsch/Englisch/Arabisch mit RTL, hell/dunkel |

## Stufe 2 (Stand 12.12.2026)

| Bereich | Umfang | Status |
| --- | --- | --- |
| Werbung | Sponsoren, Banner mit eigenem Bild und Ziellink, Kampagnen nach Stadt / Region / Land / deutschlandweit, Start- und Enddatum, faire Rotation mit einstellbarem Intervall, automatisches Ausblenden ohne passende Kampagne, Kennzeichnung „Anzeige“ in der App | Server und Admin-Panel fertig und getestet, App-Anzeige eingebaut |
| Werbestatistiken | Anzeigen, Klicks, Klickrate je Kampagne, Tag und Stadt; Zeiträume heute, gestern, 7/30 Tage, aktueller und voriger Monat, eigener Zeitraum; Export als CSV und PDF | fertig und getestet |
| Standortstatistiken | Pin-Klicks, Detailaufrufe, Routen-, Telefon- und Website-Klicks, Favoriten; doppelzählungssicher, Schutz gegen künstliche Klicks; CSV und PDF | fertig und getestet |
| Push | Geräteverwaltung ohne Konto, Nachrichten in DE/EN/AR, Gebiete, Planung, Versandprotokoll, Statistik; Versand über Firebase (kostenlos, Anleitung in `docs/PUSH-SETUP.md`) | Server und Admin-Panel fertig und getestet; Versand bewusst gesperrt, solange kein Firebase-Schlüssel hinterlegt ist |
| App-Seite Push | Einwilligung, Geräteregistrierung, Radius und Stadt, Sprache, Abmelden, Öffnen des Standorts beim Klick | fertig eingebaut; Zustellung selbst nicht geprüft, weil hier kein Firebase-Projekt existiert |

Der Firebase-Dienstkonto-Schlüssel liegt ausschließlich auf dem Server (`data/fcm-service-account.json`, Rechte 600) oder in einer Umgebungsvariable. Er ist nicht in der Datenbank, nicht in Sicherungen, nicht in API-Antworten und nicht im App-Build. Beim App-Build werden nur die vier öffentlichen Client-Werte übergeben (`--dart-define`), siehe `docs/PUSH-SETUP.md`.

Wichtig: Klicks und Aufrufe werden in Berichten ausdrücklich als Klicks bezeichnet, nicht als Besuche. Ein Aufruf wird nie doppelt gezählt: Anzeigen und Detailaufrufe werden pro Sitzung und Zeitfenster entdoppelt, Klicks zusätzlich serverseitig begrenzt.

## Aufbau

```
halalmap/
├── app/            Flutter-App (Android, iOS, Web)
├── server/         Backend + Admin-Panel (Node.js)
│   ├── src/        Server, API, Datenbank, Seed
│   ├── public/     Admin-Panel (HTML/CSS/JS, Leaflet lokal)
│   ├── test/       API-Testlauf (100 Prüfungen)
│   └── data/       SQLite-Datenbank und Uploads (wird angelegt)
├── docs/           Anleitungen, Testbericht, Kosten
└── tools/          E2E-Tests des Admin-Panels (Puppeteer, nur Entwicklung)
```

## Schnellstart Backend

```bash
cd server
node --version        # 22.5 oder neuer
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='DeinSicheresPasswort' npm start
```

Aufrufen: `http://localhost:8787/admin/`

Ohne `ADMIN_PASSWORD` legt der Server ein Zufallspasswort an und zeigt es **einmal** in der Konsole an. Beim ersten Start werden Kategorien, 30 Städte und 15 als **Demo** gekennzeichnete Standorte angelegt (`SEED_DEMO=0` überspringt die Demo-Daten).

## Schnellstart App

```bash
cd app
flutter pub get
flutter run                       # Gerät oder Emulator
flutter build apk --release       # APK für Android
flutter build appbundle --release # AAB für Google Play
```

Die App startet ohne Server mit den gebündelten Demo-Daten (klar als Demo gekennzeichnet). Unter **Einstellungen → Server-Adresse** wird die eigene API eingetragen, danach kommen die echten Standorte.

## Wichtige Regeln im System

- Nur Standorte mit Status **geprüft** und gesetztem Veröffentlichungs-Flag sind öffentlich. Ungeprüfte, zur erneuten Prüfung markierte und deaktivierte Standorte sind über die API nicht abrufbar (im Test geprüft).
- Ein Prüfstatus lässt sich nur über die Statusaktion mit **Pflichtnotiz** ändern. Die Notiz landet intern und im Protokoll.
- Interne Notizen, Zertifikatsdokumente und Prüfdaten werden nie an die App ausgeliefert.
- Es gibt keine Nutzerkonten in der App. Favoriten und Einstellungen liegen ausschließlich auf dem Gerät.

## APK bauen

Der lokale Android-Build ist auf der Entwicklungsmaschine nicht möglich (zu wenig Arbeitsspeicher, der Gradle-Daemon wird beendet). Fertig eingerichtet ist deshalb `.github/workflows/build-apk.yml`: Repository anlegen, Projekt hochladen, im Reiter **Actions** die Debug-APK herunterladen. Schritt für Schritt in `docs/BUILD-APK-GITHUB.md`.

## Dokumentation

- `docs/INSTALL.md` – Installation, Konfiguration, Betrieb
- `docs/PLAYSTORE.md` – Veröffentlichung im Play Store, iOS-Vorbereitung
- `docs/MAINTENANCE.md` – Wartung, Updates, Sicherung
- `docs/SERVICES-AND-COSTS.md` – externe Dienste und laufende Kosten
- `docs/TESTBERICHT.md` – was tatsächlich geprüft wurde
- `docs/CHANGELOG.md` – Versionshistorie
- `docs/BUILD-APK-GITHUB.md` – APK über GitHub Actions bauen und herunterladen
- `docs/IMPORT-EXCEL.md` – Standorte und Fotos per Excel und ZIP importieren
