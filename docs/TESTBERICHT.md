# Testbericht – Stufe 1 (11.12.2026)

Getestet wurde in einer Linux-Umgebung (1 vCPU, 2 GB RAM) mit Flutter 3.50.3 / Dart 3.14.3, Node.js 22.23, Chrome 157 (headless).

## 1. Backend und API – automatischer Testlauf

`server/test/api.test.js` gegen einen frisch gestarteten Server mit leerer Datenbank:

**Ergebnis: 100 von 100 Prüfungen bestanden, 0 fehlgeschlagen.**

Geprüft wurden unter anderem:

| Bereich | Prüfungen |
| --- | --- |
| Öffentliche Endpunkte | Health, Konfiguration, Kategorien, Städte, Standortliste, Detailseite |
| Sichtbarkeitsregel | nur 12 der 15 Demo-Standorte öffentlich; Standorte mit Status „Prüfung ausstehend“, „Erneute Prüfung“ und „Deaktiviert“ liefern 404; interne Notizen werden nicht ausgeliefert |
| Suche und Filter | Kategorie, Stadt, Name, Küchenrichtung, Zertifikat, kein Alkohol, kein Schweinefleisch, Radius 5 km, Kartenausschnitt (Bounding-Box), „jetzt geöffnet“, Abruf bestimmter IDs, Sortierung nach Entfernung und Name |
| Zugriffsschutz | Admin-API ohne Login 401, falsches Passwort 401, Mutation ohne CSRF-Header 403, Rate-Limit beim Login |
| Standortverwaltung | Validierungsfehler, Anlegen, Bearbeiten, ungültige Koordinaten, Öffnungszeiten ersetzen |
| Prüfstatus | Freigabe ohne Notiz abgelehnt, Freigabe mit Notiz setzt „letzte Prüfung“ und „nächste Prüfung“, Status „Erneute Prüfung“ nimmt den Standort offline, Wiederfreigabe |
| Bilder | Upload als Base64, Abruf über URL, Ablehnung von Nicht-Bildern, Löschen |
| CSV | Export mit Kopfzeile, Import-Vorschau (neu/aktualisiert/übersprungen), Import, erneuter Import aktualisiert statt zu duplizieren, Öffnungszeiten aus CSV |
| Duplikate / Sammelbearbeitung | Duplikaterkennung, Sammeländerung mit Wirkungskontrolle |
| Rollen | Redakteur darf anlegen und bearbeiten, aber nicht Einstellungen ändern, Benutzer verwalten oder löschen; Nur-Leser darf nichts anlegen |
| Meldungen, Protokoll, Einstellungen | Meldung aus der App, Statuswechsel, Protokolleinträge für Statuswechsel und Login, Einstellung wirkt auf die App-Konfiguration |
| Dashboard, Backup | Kennzahlen, Städteverteilung, vollständiges Backup, Wiederherstellung mit Datenkontrolle |
| Sitzung | Logout macht die Sitzung ungültig |

## 2. Admin-Panel im echten Browser

Automatisierter Durchlauf mit Chrome (Puppeteer), Desktop 1440×950 und Mobil 390×844:

- Login über das Formular, Dashboard lädt Kennzahlen und Verteilungen.
- Standortliste zeigt 15 Standorte, Filter „Prüfung ausstehend“ liefert genau den erwarteten Standort.
- Editor öffnet mit Karte (6 Kacheln geladen), Öffnungszeiten und Prüfbereich.
- Neuer Standort über die Oberfläche angelegt (Name, Stadt, Straße, PLZ, Pin auf der Karte) → Datensatz mit ID 16.
- Prüfstatus über den Dialog mit Pflichtnotiz auf „Geprüft“ gesetzt → Badge „Geprüft“, Notiz im internen Feld gespeichert.
- Öffentliche API liefert den neuen Standort danach mit HTTP 200.
- Einstellungen, Kategorien und Protokoll laden; Protokoll enthält die Aktionen.
- Mobilansicht 390 px: Dashboard und Liste ohne Layoutfehler.
- **0 Konsolenfehler** während des Durchlaufs (eine 401-Meldung beim initialen Sitzungscheck vor dem Login ist erwartet).

Screenshots: `shots/admin-01-login.png` … `shots/admin-13-mobile-locations.png`.

## 3. Flutter-App

- `flutter analyze`: **keine Fehler, keine Warnungen**; offen sind Hinweise (Deprecations des Material-Imports, `RadioListTile.groupValue`).
- `flutter test`: **8 von 8 Tests bestanden** (Öffnungszeiten inkl. Zeit über Mitternacht, Entfernungsberechnung, Modell-Parsing, Übersetzungen für DE/EN/AR).
- `flutter build web --release`: erfolgreich. Die App wurde in Chrome mit Telefonbreite 390×844 tatsächlich bedient und dabei geprüft:

| Prüfung | Ergebnis |
| --- | --- |
| Karte als Startseite | lädt OpenStreetMap-Kacheln, zeigt alle 12 Demo-Standorte als farbige Pins je Kategorie, nahe Standorte als Cluster mit Zahl (Screenshot `app-01-map.png`) |
| Wechsel zur Liste | Bottom-Navigation öffnet „Entdecken“ mit Suchfeld, Kategorie-Chips, 12 Ergebnissen, Karten mit Halal-Badge, Öffnungsstatus, Entfernung und Demo-Kennzeichnung (`app-02-discover.png`) |
| Detailseite | Antippen einer Karte öffnet die Detailseite mit Halal-Status, Öffnungsstatus, Route-Knopf, Favoriten-Herz, Adresse, Öffnungszeiten (heutiger Tag hervorgehoben) und Beschreibung (`app-03-detail.png`) |
| Arabisch / RTL | komplette Oberfläche auf Arabisch, Layout gespiegelt, Navigation von rechts, Karte und Liste unverändert lesbar (`app-04-map-arabic.png`, `app-05-discover-arabic.png`) |
| Schnellansicht | Antippen eines Pins öffnet die Schnellansicht am unteren Rand mit Name, Kategorie, Halal-Badge, Status, Adresse, „Route starten“, Favorit und „Weitere Informationen“ (`app-08-quick-sheet.png`) |
| Demo-Kennzeichnung | Banner „Demo-Daten – keine echten Betriebe“ auf jeder Ansicht, zusätzlich Badge je Eintrag |
| Konsolenfehler | 0 während aller Durchläufe |

Beim Sichtprüfen gefundener und behobener Fehler: die Karte startete ohne Standortfreigabe auf Zoomstufe 11,5 und zeigte dadurch einen leeren Ausschnitt. Startzoom ohne Standort ist jetzt 5,6 (Deutschlandübersicht mit allen Pins). Nach dem Fix erneut gebaut und erneut geprüft.

## 4. Android-Build: auf dieser Maschine nicht möglich

Zwei Versuche, beide abgebrochen:

| Versuch | Einstellung | Ergebnis |
| --- | --- | --- |
| Release-APK | Gradle-Heap 1280 MB, R8 aus (`--no-shrink`) | nach 193 s: „Gradle build daemon disappeared unexpectedly“ |
| Debug-APK | Gradle-Heap 900 MB | nach 122 s: derselbe Abbruch |

Ursache: 1 CPU-Kern und 2 GB Arbeitsspeicher ohne Swap; der Gradle-Daemon wird vom System beendet. Flutter, JDK 17 und Android SDK 36 sind installiert und `flutter doctor` ist für Android grün – es scheitert allein am Speicher, nicht an der Einrichtung. Deshalb liegt der Build jetzt als GitHub-Actions-Workflow bei (`docs/BUILD-APK-GITHUB.md`): Repository anlegen, hochladen, im Reiter Actions die Debug-APK herunterladen.

## 5. Was gebaut, aber nicht auf einem echten Gerät geprüft ist

- Die App lief im Browser (Web-Build) und in automatisierten Tests, nicht auf einem Android-Gerät oder Emulator.
- Standortabfrage über das Gerät, Kartenkacheln auf dem Gerät und das Öffnen externer Navigations-Apps sind umgesetzt, aber nicht auf Hardware geprüft.
- Die APK ist noch nicht gebaut (siehe oben).

## 6. Stufe 2 – Werbung, Statistiken, Push (12.12.2026)

### Automatischer Testlauf

`server/test/stage2.test.js` gegen einen frisch gestarteten Server: **61 von 61 Prüfungen bestanden, 0 fehlgeschlagen.**
Der Testlauf für Stufe 1 lief zusätzlich auf einer leeren Datenbank erneut durch: **100 von 100 bestanden** (keine Regression).

Geprüft wurden unter anderem:

| Bereich | Prüfungen |
| --- | --- |
| Werbeauslieferung | Berlin bekommt Stadt- und Bundes-Kampagne, München nur die deutschlandweite, Stadt- vor Bundes-Kampagne, jede Auslieferung als Werbung gekennzeichnet, Bild und Ziellink gesetzt, Stadterkennung aus Koordinaten |
| Kampagnen-Regeln | abgelaufene Kampagnen werden nicht ausgeliefert, pausierte verschwinden sofort, globale Abschaltung liefert nichts (App blendet den Bereich aus) |
| Ereignisse | Anzeige und Klick werden gespeichert, derselbe Klick und dieselbe Anzeige derselben Sitzung nicht doppelt, Detailaufruf nur einmal, Pin- und Routenklick gezählt, ungültige Sitzung abgelehnt, unbekannte Ereignisse und fremde Standorte verworfen |
| Werbestatistik | Anzeigen, Klicks, Klickrate, Auswertung nach Kampagne, Tag und Stadt, Zeitraum „heute“ beginnt heute, eigener Zeitraum ohne Daten liefert 0 |
| Standortstatistik | Detailaufrufe und Routen-Klicks gezählt, Standortzeile genau ein Detailaufruf, CSV korrekt |
| Sponsoren/Banner | Sponsor anlegen, Banner ohne Bild abgelehnt, `javascript:`-Ziellink abgelehnt, Banner und Kampagne anlegen, neue Kampagne ausgeliefert |
| Push | Status abrufbar, Firebase korrekt als „nicht eingerichtet“ gemeldet, Gerät registrieren und aktualisieren, Benachrichtigungen abschalten, Gerät abmelden, Nachricht als Entwurf und als geplante Nachricht, **Versand ohne Firebase wird mit Fehlercode `push_not_configured` abgelehnt**, Statistik zählt Geräte |
| Automatik | Freigabe eines Standorts erzeugt ohne Firebase **keine** Push-Nachricht (kein vorgetäuschter Versand) |

### PDF-Export

Der PDF-Erzeuger ist selbst geschrieben (keine Bibliothek, keine Kosten). Geprüft: HTTP 200, `application/pdf`, gültiger Kopf `%PDF-1.4`, 2.002 Bytes mit Daten, Tabellenkopf und Fußzeile.

### App gegen den echten Server (Ende-zu-Ende)

Web-Build der App mit eingetragener Server-Adresse in Chrome, Telefonbreite 390×844:

- 12 Standorte kamen live aus der API (nicht aus den Demo-Daten).
- Das Werbebanner erschien über der unteren Navigation, mit echtem Bannerbild aus der Kampagne und der Kennzeichnung „Anzeige“ (Screenshot `app-10-map-with-ad.png`).
- Nach dem Durchlauf standen in der Server-Datenbank genau **1 Anzeige (Impression)** und **1 Detailaufruf** – die App meldet Ereignisse also tatsächlich, und zwar nicht doppelt.
- 0 Konsolenfehler.

Dabei gefunden und behoben:

1. **Bild-URLs relativ:** Banner- und Standortbilder kamen als `/uploads/...` zurück und wurden in der App nicht aufgelöst. Jetzt wird die Server-Adresse vorangestellt.
2. **CORS für Bilder:** Der Web-Build durfte `/uploads/...` nicht laden, weil nur die API CORS-Kopfzeilen setzte. Jetzt liefert der Server für Bilder `Access-Control-Allow-Origin: *`. Auf Android/iOS war das nie ein Problem, für die Web-Version schon.

### Admin-Panel Stufe 2

Automatisierter Chrome-Durchlauf: Login, **Werbung** (Sponsoren, Banner mit Vorschau, Kampagnen mit Gebiet, Laufzeit, Rotation, Anzeigen und Klicks), **Statistiken** (Zeiträume, Kennzahlen, Balken pro Tag, Tabellen je Kampagne, Stadt und Standort, CSV- und PDF-Knöpfe), **Push** (Gerätezahlen nach Stadt und Sprache, Nachrichtenformular mit DE/EN/AR, Nachrichtenliste, gesperrter Sende-Knopf ohne Firebase). Nur die erwartete 401-Meldung vor dem Login, sonst keine Konsolenfehler.

Screenshots: `admin-20-ads.png`, `admin-21-stats.png`, `admin-22-push.png`.

## 7. Push in der App und Schutz des Dienstkonto-Schlüssels (12.12.2026)

### Schlüssel getrennt (geprüft)

| Prüfung | Ergebnis |
| --- | --- |
| Einstellungen enthalten keinen Schlüssel | bestanden |
| JSON-Sicherung enthält keinen Schlüssel | bestanden |
| Schlüssel über die Einstellungen hinterlegen | wird ignoriert, nicht gespeichert, nicht zurückgegeben (bestanden) |
| Alte Sicherung mit Schlüssel einspielen | Schlüssel wird verworfen, normale Einstellungen kommen zurück (bestanden) |
| Alte Datenbank mit Schlüssel in den Einstellungen | beim Start automatisch in `fcm-service-account.json` verschoben (Rechte 600), Zeile gelöscht, nicht mehr in `allSettings` (bestanden) |
| Wiederherstellung einer unvollständigen Sicherung | leert nur enthaltene Tabellen, Benutzerkonten bleiben erhalten (bestanden) |

Der Stufe-2-Testlauf umfasst damit **69 Prüfungen, alle bestanden**.

### App-Seite Push (eingebaut, teilweise geprüft)

Geprüft:
- Die App startet ohne Firebase-Werte, `flutter analyze` ohne Fehler und Warnungen, `flutter test` 8 von 8 bestanden.
- Einstellungen → Benachrichtigungen erscheint mit gesperrtem Schalter und dem Hinweis „Push ist in dieser App-Version nicht eingerichtet (Firebase-Werte fehlen beim Build)“ (Screenshot `app-15-settings-push-detail.png`).
- Radius, Stadt und Abmelden sind im Code an die Server-Schnittstellen angebunden; die Schnittstellen selbst sind im API-Test abgedeckt (Registrieren, Aktualisieren, Abschalten, Abmelden, Gerätezählung).
- Zusätzlich mit Testwerten gebaut (`--dart-define` mit Platzhaltern): Der Schalter ist dann bedienbar, und das Antippen öffnet den Einwilligungsdialog mit dem vollständigen Text zu den gespeicherten Daten (Screenshot `app-17-push-consent.png`). Abbrechen und Einschalten sind vorhanden; der weitere Weg (Berechtigung, Token) scheitert in diesem Aufbau erwartungsgemäß, weil es kein echtes Firebase-Projekt gibt.

Nicht geprüft, weil kein Firebase-Projekt vorhanden ist:
- Abruf eines echten FCM-Tokens,
- Zustellung und Anzeige einer Nachricht auf Android oder iOS,
- Öffnen der Detailseite durch Antippen einer echten Benachrichtigung,
- Verhalten bei abgelehnter Benachrichtigungs-Berechtigung auf einem echten Gerät.

## 8. Bewusst nicht enthalten (Stufe 2)

In der App fehlt noch die Push-Anbindung (Geräteregistrierung, Radius- und Stadteinstellung, Öffnen des Standorts beim Klick). Server, Admin-Panel, Versand und Statistik sind fertig; ohne Firebase-Schlüssel wird bewusst nichts gesendet. Excel-Export gibt es nicht als .xlsx – die CSV öffnet Excel direkt, und der PDF-Export ist ein echter PDF-Bericht. Ein Test auf einem echten Android-Gerät war hier nicht möglich.

# Testbericht – Funktionspaket (17.12.2026)

Neu geprüft nach dem Ausbau vom 17.12. (Quellen, Tickets, Zertifikate, Fotos, Excel):

| Testlauf | Ergebnis |
| --- | --- |
| `server/test/api.test.js` | 100 von 100 Prüfungen bestanden |
| `server/test/stage2.test.js` | 93 von 93 Prüfungen bestanden |
| `server/test/features.test.js` (neu) | 128 von 128 Prüfungen bestanden |
| `app/test/widget_test.dart` | 23 von 23 Prüfungen bestanden |
| `flutter analyze` | 0 Fehler, 0 Warnungen (nur Hinweise zu veralteten Flutter-APIs) |

Der neue Server-Test deckt ab: Quelle und Zertifikatsprüfer in der öffentlichen Schnittstelle, alle vier Melde-Arten samt Ablehnung unvollständiger Meldungen, die alte `/reports`-Schnittstelle, Ticket-Liste mit Zählern, Statuswechsel und Notiz, Standort-Entwurf aus einer Meldung (und die Ablehnung eines zweiten Entwurfs), die Übersicht aller Geschäfte, Excel-Export (Datei wird mit einem echten XLSX-Leser wieder eingelesen), Excel-Import mit Vorschau, Aktualisierung statt Verdopplung, Quelle und Zertifikatsprüfer im Import sowie Foto-ZIP mit Tabelle und die Meldung nicht zuordenbarer Bilder.

Die Excel-Dateien wurden zusätzlich mit einem unabhängigen Leser (openpyxl) geöffnet; Spalten, Umlaute und Zahlen kamen korrekt an. Umgekehrt liest der Import auch Dateien, die Excel/LibreOffice selbst erzeugt haben (getestet mit einer Datei aus openpyxl, zwei Blätter).

**Nicht auf einem Gerät geprüft:** Die APK aus diesem Stand wurde gebaut, aber nicht auf einem Android-Gerät gestartet. Die Bildschirmprüfungen liefen im Web-Build im Browser.

## Nachtrag 17.12.: Zuordnung beim Massenimport

Der Import ordnet Zeilen nicht mehr über den Namen allein zu. Geprüft mit erfundenen Testdaten: zwei Filialen gleichen Namens in einer Stadt (Teststraße 1 und 2), Import einer Zeile mit Straße 2 ändert nur diese Filiale; eine dritte, unbekannte Straße wird als Konflikt gemeldet und schreibt nichts; eine Zeile ohne Adresse bei zwei gleichnamigen Filialen ist ein Konflikt mit beiden Standort-IDs; eine Zeile mit Standort-ID ändert genau diesen Standort, auch bei geändertem Namen; eine unbekannte ID ist ein Konflikt; der eigene Excel-Export lässt sich ohne Konflikt und ohne Duplikate wieder einlesen; ein Foto mit mehrdeutigem Namen wird keinem der beiden Standorte angehängt. Keine echten Daten verwendet.

## Nachtrag 17.12.: Schnellansichten in der Übersicht

Die Seite "Geschäfte" zeigt je Standort die Schnellansichten (gesamt und letzte 30 Tage). Geprüft: drei Ereignisse mit drei verschiedenen Sitzungskennungen ergeben in der Übersicht und in der Statistik dieselbe Zahl 3; die öffentliche Standort-Schnittstelle enthält kein Feld dafür. Im Browser gegengeprüft (Übersicht 6, Statistik 3).

## Nachtrag 17.12.: Fotos und Farben

Foto-Import geprüft mit: Datei über die Tabelle zugeordnet, Datei über den Namen des Ladens, BMP übernommen, HEIC mit Formatgrund abgelehnt, Textdatei als "keine Bilddatei" gemeldet, eine Datei mit Bild-Endung aber falschem Inhalt abgelehnt, Modus "ersetzen" löscht die alten Fotos des Ladens und lässt genau eines übrig, Modus "hinzufügen" lässt sie stehen, mehrdeutiger Name wird keinem Laden zugeordnet. Farben: ungültige Farbe wird mit Feldfehler abgelehnt, gültige Farbe erscheint in der App-Konfiguration, Admin-Farbe wird gespeichert. In der App: Textfarbe passt sich an, Kontrast über 4,4:1 hell und dunkel, Standard-Grün ohne Angabe, ungültiger Wert fällt auf das Standard-Grün zurück.

## Nachtrag 17.12.: Ersetzen-Modus beim Foto-Import

Geprüft mit erfundenen Daten: Vorschau meldet einen betroffenen Laden und zwei zu ersetzende Fotos und ändert nichts; ein gültiges Bild und eine HEIC-Datei für denselben Laden führen dazu, dass der Laden gar nicht angefasst wird (alte Fotos bleiben, Bericht nennt beide Gründe); ein Schreibfehler nach gültiger Zuordnung (Upload-Ordner kurz schreibgeschützt) rollt zurück, der Bericht nennt "Speichern fehlgeschlagen", die alten Fotos bleiben; danach ersetzt ein sauberer Import die Fotos wie erwartet. Vor dieser Änderung hätte der Ersetzen-Modus die alten Fotos bereits gelöscht, bevor die neuen geschrieben waren – das war ein echter Datenverlust-Pfad, jetzt behoben.
