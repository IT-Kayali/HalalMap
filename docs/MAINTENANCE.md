# Wartung und Aktualisierung

## Regelmäßige Aufgaben

| Rhythmus | Aufgabe |
| --- | --- |
| wöchentlich | **Prüfungen** im Admin-Panel öffnen, fällige Standorte nachprüfen, Status mit Notiz setzen |
| wöchentlich | **Meldungen** aus der App durchsehen und abarbeiten |
| monatlich | Neue Standorte ergänzen, Bilder prüfen, Städte pflegen |
| monatlich | Sicherung herunterladen und den Ordner `DATA_DIR` extern sichern |
| bei Bedarf | Benutzer anlegen/deaktivieren, Passwörter erneuern |

## Prüfzyklus

- Beim Freigeben wird automatisch die nächste Prüfung in 6 Monaten gesetzt (änderbar im Editor).
- Fällige Prüfungen erscheinen im Dashboard und in der Prüfliste.
- Läuft ein Zertifikat ab, Status auf **Erneute Prüfung** setzen – der Standort verschwindet damit sofort aus der App.
- Gesponserte Standorte durchlaufen denselben Prüfstatus wie alle anderen. Es gibt bewusst keine bevorzugte Freigabe.

## App aktualisieren

```bash
cd app
# version in pubspec.yaml erhöhen, z. B. 1.0.1+2
flutter pub get
flutter build apk --release
flutter build appbundle --release
```

Die Version erscheint in der App unter Einstellungen → Version. Im Play Store die neue AAB hochladen, Release-Notes aus `docs/CHANGELOG.md` übernehmen.

## Backend aktualisieren

1. Sicherung erstellen (JSON + Datenbankdatei).
2. Neuen Code einspielen.
3. `npm start` – die Datenbankstruktur wird beim Start automatisch ergänzt (`CREATE TABLE IF NOT EXISTS`), bestehende Daten bleiben erhalten.
4. Bei strukturellen Änderungen zusätzlich ein Migrationsskript einspielen (nicht in Stufe 1 enthalten, da das Schema stabil ist).

## Neue Sprache hinzufügen

`app/lib/l10n.dart`: in `_strings` je Schlüssel einen vierten Eintrag ergänzen und den Sprachcode in `L.supported` aufnehmen. Die arabische Übersetzung zeigt, wie RTL funktioniert (Automatik über `Directionality`).

## Neue Kategorie hinzufügen

Admin-Panel → **Kategorien** → neue Kategorie mit Schlüssel, Namen (DE/EN/AR) und Farbe. In der App erscheint sie automatisch im Filter. Für ein eigenes Symbol: `categoryIcon()` in `app/lib/widgets.dart` ergänzen.

## Fehlersuche

| Symptom | Ursache / Lösung |
| --- | --- |
| App zeigt „Demo-Daten“ | App ohne `API_BASE_URL` gebaut, oder der Server war noch nie erreichbar (sonst zeigt die App die gespeicherten Daten) |
| App zeigt „Offline – gespeicherte Daten vom …“ | Server gerade nicht erreichbar; die App zeigt den letzten Stand. „Erneut versuchen“ fragt sofort neu |
| Login im Admin-Panel schlägt fehl | Konto deaktiviert, Passwort falsch oder Rate-Limit (10 Versuche / 10 Minuten) |
| Standort erscheint nicht in der App | Status nicht „geprüft“ oder Veröffentlichung nicht gesetzt |
| Änderung im Admin erscheint in der App erst später | Gewollt: Die App fragt höchstens alle 15 Minuten nach neuen Daten (beim Start oder beim Zurückkehren in die App). Der Server selbst liefert Änderungen sofort. „Erneut versuchen“ bzw. ein Neustart nach 15 Minuten zeigt sie |
| Karte lädt keine Kacheln | Kachel-URL in den Einstellungen prüfen, Internetverbindung |
| „Anfrage blockiert (CSRF-Schutz)“ | Aufruf ohne Admin-Panel-Sitzung, z. B. direkt per `curl` ohne `x-requested-with`-Header |
