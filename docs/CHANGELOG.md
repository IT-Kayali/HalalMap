# Changelog

## 1.1.1 – 12.12.2026

### Push in der App
- Einwilligungsdialog vor dem Einschalten, der nennt, was gespeichert wird.
- Geräteregistrierung beim Server mit Sprache, Radius, Stadt und – nur nach Freigabe – Koordinaten.
- Radius 1–50 km und Stadt direkt in den Einstellungen änderbar, Abmelden löscht Registrierung und lokale Kennung.
- Klick auf eine Benachrichtigung öffnet die Detailseite des Standorts.
- Ohne Firebase-Werte beim Build bleibt der Schalter gesperrt und die App sagt das ehrlich.
- Android: `POST_NOTIFICATIONS`, Standortberechtigungen; iOS: Standorttext und Hintergrundmodus für Benachrichtigungen.

### Sicherheit
- Der Firebase-Dienstkonto-Schlüssel liegt nicht mehr in der Datenbank, sondern ausschließlich als Datei auf dem Server (`data/fcm-service-account.json`, Rechte 600) oder in einer Umgebungsvariable.
- Einstellungen, API-Antworten und JSON-Sicherungen enthalten keinen Schlüssel mehr; das Admin-Panel zeigt nur, ob einer gesetzt ist.
- Alte Datenbanken mit Schlüssel in den Einstellungen werden beim Start automatisch migriert (Schlüssel in die Datei, Zeile gelöscht).
- Sicherungen mit Schlüssel aus alten Versionen werden beim Einspielen bereinigt.
- Wiederherstellung leert nur Tabellen, die in der Sicherung enthalten sind – eine unvollständige Datei löscht keine Benutzerkonten mehr.


## 1.1.0 – 12.12.2026 (Stufe 2)

### Werbung
- Sponsoren, Banner (Bild-Upload, Ziellink) und Kampagnen mit Gebiet (Stadt, Region, Land, deutschlandweit), Laufzeit, Rotationsintervall und Gewicht.
- Auslieferung über die App-API: Stadt schlägt Region schlägt Land; abgelaufene, pausierte und globale Abschaltung werden berücksichtigt; ohne passende Kampagne liefert die API nichts und die App blendet den Bereich aus.
- Faire Rotation: innerhalb einer Stunde bevorzugt die Kampagne mit den wenigsten Anzeigen bezogen auf ihr Gewicht.
- Werbebanner in der App über der unteren Navigation, mit Kennzeichnung „Anzeige“, Rotation und Klick auf den Ziellink.

### Statistiken
- Ereigniserfassung ohne Geräte-IDs: nur Sitzungskennung, optional Stadt und Land. Anzeigen 30 Minuten, Klicks 1 Minute, Detailaufrufe 60 Minuten entdoppelt; Begrenzung auf 600 Ereignisse pro Sitzung und Stunde.
- Werbestatistik mit Anzeigen, Klicks, Klickrate, Auswertung nach Kampagne, Tag und Stadt.
- Standortstatistik je Standort (Pin-Klicks, Detailaufrufe, Routen-, Telefon- und Website-Klicks, Favoriten), nach Tag und Stadt.
- Zeiträume heute, gestern, letzte 7 und 30 Tage, aktueller und voriger Monat, eigener Zeitraum.
- Export als CSV und PDF (eigener PDF-Erzeuger, keine zusätzlichen Kosten). Hinweis in jedem Bericht: Klicks sind keine Besuche.

### Push
- Geräteverwaltung ohne Konto (Token, Plattform, Sprache, Radius, Stadt, Land, Koordinaten nur nach Freigabe), Abmelden und Abschalten.
- Nachrichten in Deutsch, Englisch und Arabisch, Gebiete Stadt/Region/Land/deutschlandweit, sofortiger oder geplanter Versand, Versandprotokoll, Push-Statistik.
- Automatischer Entwurf beim Freigeben eines Standorts, Versand nur im Umkreis des Geräts oder in derselben Stadt, höchstens einmal pro Gerät und Standort.
- Versand über Firebase Cloud Messaging; ohne hinterlegten Schlüssel wird der Versand gesperrt und klar als „nicht eingerichtet“ gemeldet. Anleitung: `docs/PUSH-SETUP.md`.


## 1.0.0 – 11.12.2026 (Stufe 1)

Erste vollständige Stufe: Backend, Admin-Panel und Flutter-App.

### Backend
- SQLite-Datenmodell für Standorte, Kategorien, Städte, Öffnungszeiten, Bilder, Meldungen, Benutzer, Sitzungen, Protokoll und Einstellungen.
- REST-API mit öffentlichem und administrativem Teil.
- Anmeldung mit scrypt-Passworthashes, Sitzungen (12 h), Rollen `admin` / `editor` / `viewer`.
- CSRF-Schutz für alle schreibenden Admin-Aufrufe, Login-Rate-Limit, Sicherheits-Header.
- Öffentliche API liefert ausschließlich geprüfte, veröffentlichte Standorte; interne Felder werden herausgefiltert.
- Öffnungszeiten inklusive Zeiträumen über Mitternacht, Öffnungsstatus wird serverseitig berechnet.
- CSV-Export und -Import (Semikolon oder Komma, deutsche Spaltennamen, Aktualisierung statt Duplikat), Duplikaterkennung.
- JSON-Backup und Wiederherstellung.
- Testlauf mit 100 Prüfungen (`server/test/api.test.js`).

### Admin-Panel
- Login, Dashboard mit Kennzahlen und Verteilungen.
- Standortliste mit Suche, Filtern, Sammelbearbeitung, CSV-Import/Export.
- Standort-Editor mit Leaflet-Karte, Pin per Klick, Adresssuche über OpenStreetMap, Öffnungszeiten-Editor, Bild- und Logo-Upload.
- Prüfstatus nur über protokollierte Aktion mit Pflichtnotiz.
- Prüfliste für fällige erneute Prüfungen, Meldungen aus der App, Kategorien, Städte, Benutzer und Rollen, Protokoll, Einstellungen inklusive Impressum und Datenschutz.
- Responsives Layout bis 390 px Breite.

### App
- Karte als Startseite mit OpenStreetMap-Kacheln (flutter_map), Anbieter über die Server-Einstellung austauschbar.
- Standort nach Zustimmung, sonst Stadtwahl; Karte bleibt auch ohne Standort nutzbar.
- Eigene Karten-Pins je Kategorie, Zusammenfassung naher Pins zu Clustern.
- Schnellansicht beim Antippen eines Pins (Route, Favorit, Details), Detailseite mit allen Angaben und ausgeblendeten Leerfeldern.
- Suche und Filter (Kategorie, Radius 1/5/10/25/50 km und eigener Radius, geöffnet, zertifiziert, kein Alkohol, kein Schweinefleisch), Sortierung.
- Favoriten lokal ohne Konto, Favoritenliste mit Sortierung und Route.
- Deutsch, Englisch, Arabisch (RTL), helles und dunkles Design, Systemsprache als Vorgabe.
- Demo-Daten als Asset, damit die App ohne Server bedienbar ist; klare Demo-Kennzeichnung.
