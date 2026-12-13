# Veröffentlichung im Play Store und iOS-Vorbereitung

## Android (Google Play)

1. **Konto:** Google Play Console (einmalig 25 USD).
2. **Signaturschlüssel erzeugen** (einmalig, sicher aufbewahren – ohne ihn sind keine Updates möglich):
   ```bash
   keytool -genkey -v -keystore ~/halalmap-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   ```
3. `app/android/key.properties` anlegen (nicht ins Repository):
   ```
   storePassword=…
   keyPassword=…
   keyAlias=upload
   storeFile=/home/benutzer/halalmap-upload.jks
   ```
4. `app/android/app/build.gradle.kts` um die Signatur ergänzen (Block `signingConfigs` mit `key.properties`) und `flutter build appbundle --release` ausführen.
5. **App-Eintrag** in der Play Console anlegen: Name „HalalMap“, Standardsprache Deutsch, Kategorie „Reisen & Lokales“ oder „Essen & Trinken“.
6. **Store-Unterlagen:** Icon 512×512 px, Feature-Grafik 1024×500 px, mindestens 2 Screenshots je Gerätetyp, Kurzbeschreibung (80 Zeichen), vollständige Beschreibung.
7. **Datensicherheit-Formular:** „Es werden keine Nutzerdaten erhoben“ ist korrekt für Stufe 1 – Standort bleibt auf dem Gerät, keine Konten, keine Werbe-IDs. Kartenkacheln laden von OpenStreetMap; das ist keine Datenerhebung durch die App.
8. **Datenschutzerklärung:** öffentliche URL erforderlich (Text im Admin-Panel unter Einstellungen pflegen und auf einer Webseite veröffentlichen).
9. **Inhaltsfreigabe / Zielgruppe:** keine Kinder-App; Altersfreigabe niedrig.
10. Nach der Prüfung (wenige Tage) ist die App öffentlich. Updates laufen über eine neue AAB mit erhöhter `version`.

## iOS (Apple)

Hier **nicht gebaut** – es gibt in dieser Umgebung kein macOS und keine Apple-Zertifikate. Vorbereitet ist:

- vollständiges Flutter-Projekt mit `ios/`-Ordner und Bundle-ID `de.halalmap.halalmapApp`,
- Berechtigungstext für den Standort in `app/ios/Runner/Info.plist` (`NSLocationWhenInUseUsageDescription`) – vor dem ersten Build prüfen/übersetzen,
- keine Abhängigkeit von Android-spezifischen Plugins.

Schritte auf einem Mac:

1. Apple Developer Program (99 USD/Jahr), App-ID im Developer-Portal anlegen.
2. `cd app && flutter pub get && cd ios && pod install`
3. In Xcode das Team wählen, Zertifikat und Provisioning-Profil setzen.
4. `flutter build ipa --release` erzeugt die `.ipa`, hochladen über Xcode Organizer oder Transporter.
5. App Store Connect: Eintrag, Screenshots (6,7" und 6,1"), Datenschutz-Angaben („keine Daten erfasst“), Prüfung beantragen.

## Was vor der Veröffentlichung noch von dir gebraucht wird

| Was | Warum | Woher | Wie bereitstellen |
| --- | --- | --- | --- |
| Server mit Domain und HTTPS | App braucht eine erreichbare API | Hosting-Anbieter (z. B. Hetzner, Netcup, Railway) | Zugangsdaten selbst einrichten, API-Adresse in der App eintragen |
| Impressum und Datenschutzerklärung (geprüft) | Pflicht in Deutschland/EU | Anwalt oder Generator, danach im Admin-Panel eintragen | Text im Admin-Panel unter Einstellungen |
| Play-Store-Konto | Veröffentlichung Android | play.google.com/console | selbst anlegen, 25 USD |
| Upload-Keystore | Signatur der App | lokal erzeugen (siehe oben) | Datei sicher aufbewahren, Passwörter im Passwortmanager |
| Apple Developer Programm | Veröffentlichung iOS | developer.apple.com | selbst anlegen, 99 USD/Jahr |
| Echte Standortdaten | Demo-Daten sind erfunden | eigene Recherche und Prüfung | im Admin-Panel anlegen und freigeben |
