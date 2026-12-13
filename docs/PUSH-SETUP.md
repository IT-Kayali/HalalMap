# Push-Benachrichtigungen einrichten (Firebase Cloud Messaging)

Push funktioniert ohne Benutzerkonto in der App. Technisch braucht es einen Zustelldienst; dafür ist **Firebase Cloud Messaging (FCM)** die passende Wahl:

- **kostenlos**, ohne Begrenzung der Gerätezahl (keine Kosten pro Nutzer),
- Android **und** iOS mit einem Dienst,
- keine Konten, keine E-Mail-Adressen der Nutzer, kein Tracking.

Eine gleichwertige kostenlose Alternative ohne eigenes Konto gibt es für mobile Apps nicht: Web-Push funktioniert nur im Browser, UnifiedPush nur auf Android mit Zusatz-App, ein selbst betriebener Server (z. B. ntfy) erreicht iOS nicht zuverlässig.

**Ohne Einrichtung wird nichts gesendet.** Das Admin-Panel sperrt den Sende-Knopf und meldet „Firebase nicht eingerichtet“, statt Erfolg vorzutäuschen.

## Aufteilung der Schlüssel (wichtig)

| Wert | Wo er liegt | Geheim? |
| --- | --- | --- |
| Dienstkonto-Schlüssel (JSON mit `private_key`) | **ausschließlich auf dem Server** als Datei `data/fcm-service-account.json` (Rechte 600) oder über die Umgebungsvariablen `FCM_SERVICE_ACCOUNT_JSON` / `FCM_SERVICE_ACCOUNT_FILE` | **ja** |
| API-Key, App-ID, Sender-ID, Projekt-ID | beim App-Build als `--dart-define` | nein, öffentlich |

Der Dienstkonto-Schlüssel liegt **nicht** in der Datenbank, **nicht** in den Einstellungen, **nicht** in JSON-Sicherungen, **nicht** in API-Antworten und **nicht** im App-Build. Das Admin-Panel zeigt nur, *dass* ein Schlüssel gesetzt ist und aus welcher Quelle (Datei oder Umgebungsvariable). Es gibt bewusst kein Eingabefeld dafür.

## 1. Firebase-Projekt anlegen (ca. 5 Minuten)

1. https://console.firebase.google.com öffnen und mit dem Google-Konto anmelden.
2. **Projekt hinzufügen**, Name z. B. `halalmap` (Google Analytics kann aus bleiben).
3. **Android-App registrieren**: Paketname exakt `de.halalmap.halalmap_app` (so heißt die App im Projekt). Die heruntergeladene `google-services.json` wird **nicht** benötigt.
4. Für iOS später eine iOS-App mit Bundle-ID `de.halalmap.halalmapApp` anlegen.
5. **Projekteinstellungen → Allgemein → Deine Apps**: die vier öffentlichen Werte notieren (API-Key, App-ID, Sender-ID, Projekt-ID).

## 2. Dienstkonto-Schlüssel auf den Server legen

1. Firebase → **Projekteinstellungen → Dienstkonten → Neuen privaten Schlüssel generieren**. Es wird eine JSON-Datei heruntergeladen.
2. Datei auf den Server kopieren, in den Datenordner des Backends, und Rechte setzen:

```bash
scp ~/Downloads/halalmap-firebase-adminsdk-xxxx.json server:/var/lib/halalmap/fcm-service-account.json
ssh server 'chmod 600 /var/lib/halalmap/fcm-service-account.json'
sudo systemctl restart halalmap
```

Alternativ (z. B. bei Railway/Render) den Dateiinhalt als Umgebungsvariable `FCM_SERVICE_ACCOUNT_JSON` hinterlegen.

3. Admin-Panel → **Push**: oben muss „Firebase verbunden (halalmap)“ stehen, mit der Quelle des Schlüssels.
4. Admin-Panel → **Einstellungen**: „Push aktiv“ auf `1` (schaltet automatische Nachrichten bei neuen geprüften Standorten frei).

Wer Zugriff auf den Server hat, kann den Schlüssel lesen – deshalb den Server absichern und den Schlüssel bei Verdacht in Firebase neu erzeugen und die Datei ersetzen.

## 3. App mit Firebase verbinden

Die vier öffentlichen Werte werden beim Bauen übergeben, nicht im Code hinterlegt:

```bash
flutter build apk --release \
  --dart-define=FCM_API_KEY=AIza… \
  --dart-define=FCM_APP_ID=1:1234567890:android:abcdef \
  --dart-define=FCM_SENDER_ID=1234567890 \
  --dart-define=FCM_PROJECT_ID=halalmap
```

Ohne diese Werte startet die App normal, der Schalter unter **Einstellungen → Benachrichtigungen** bleibt gesperrt und die App sagt ehrlich: „Push ist in dieser App-Version nicht eingerichtet.“

## 4. Was die App macht (fertig eingebaut)

- **Einwilligung:** Beim Einschalten erscheint ein Dialog, der genau nennt, was gespeichert wird (Gerätekennung, Sprache, Radius, optional Stadt). Erst nach Zustimmung wird die Berechtigung angefragt.
- **Registrierung:** Holt die Gerätekennung (FCM-Token) und meldet das Gerät beim Server an – mit Sprache, Radius, gewählter Stadt und – nur wenn der Standort freigegeben ist – Koordinaten.
- **Radius und Stadt:** Radius 1–50 km per Schieberegler, Stadt über dieselbe Auswahl wie in der Karte. Änderungen gehen sofort an den Server.
- **Sprache:** Die App-Sprache (Deutsch, Englisch, Arabisch) wird mitgesendet; der Server wählt die passende Textfassung.
- **Abmelden:** Schalter aus oder „Gerät abmelden“ löscht die Registrierung auf dem Server und die lokale Kennung.
- **Klick auf die Benachrichtigung:** Öffnet direkt die Detailseite des Standorts (die Nachricht trägt die Standort-ID).
- **Android 13+:** Berechtigung `POST_NOTIFICATIONS` ist im Manifest gesetzt und wird über Firebase angefragt.
- **iOS:** `NSLocationWhenInUseUsageDescription` und Hintergrundmodus `remote-notification` sind in `Info.plist` gesetzt.

## 5. Was ohne Firebase-Projekt ungeprüft bleibt

In dieser Entwicklungsumgebung gibt es kein Firebase-Projekt, deshalb **nicht** geprüft:

- Abruf eines echten FCM-Tokens und die tatsächliche Zustellung einer Nachricht,
- Anzeige im Benachrichtigungsfach auf Android und iOS,
- Öffnen der Detailseite durch Antippen einer echten Benachrichtigung,
- Verhalten bei abgelehnter Berechtigung auf einem echten Gerät.

Geprüft ist: die App startet ohne Firebase-Werte, der Schalter ist gesperrt und der Hinweis erscheint; die Server-Schnittstellen für Registrierung, Änderung und Abmeldung funktionieren (siehe `docs/TESTBERICHT.md`).

## 6. Was der Server macht

- **Automatische Nachricht:** Wird ein Standort auf „Geprüft“ gesetzt, entsteht ein Entwurf (Stadt des Standorts, Texte in DE/EN/AR). Bei aktivierter Automatik geht er an Geräte im Umkreis ihres eingestellten Radius – oder an Geräte derselben Stadt, wenn kein Standort gespeichert ist.
- **Keine Doppelten:** Pro Gerät und Standort höchstens eine Nachricht (Tabelle `push_deliveries`).
- **Gezielte Versände:** nach Stadt, Region (über die Region der Stadt), Land oder deutschlandweit; sofort oder zeitlich geplant. Der Server prüft jede Minute, ob ein Versand fällig ist.
- **Sprache:** deutsche Pflichttexte, englische und arabische Fassungen optional; der Server wählt die Sprache des Geräts.
- **Ungültige Geräte** werden automatisch deaktiviert.

## 7. Datensparsamkeit

Gespeichert werden: Gerätekennung, Plattform, Sprache, Radius, optional Stadt, Land und Koordinaten (nur nach Freigabe des Standorts). Keine Namen, keine E-Mail-Adressen, keine dauerhafte Standortverfolgung, keine Hintergrundortung. Abschalten löscht die Registrierung.
