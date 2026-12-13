# APK ohne eigenen Rechner bauen (GitHub Actions)

Auf dieser Entwicklungsmaschine ist der lokale Android-Build nicht möglich: 1 CPU-Kern und 2 GB RAM ohne Swap, der Gradle-Daemon wird dabei vom System beendet (zweimal reproduziert, Release und Debug, auch mit reduziertem Speicher). GitHub Actions baut die APK kostenlos in der Cloud – ein Klick, kein Flutter und kein Android SDK auf dem eigenen Rechner nötig.

## Einmal einrichten (ca. 5 Minuten)

1. **Repository anlegen:** auf github.com einloggen → **New repository** → Name z. B. `halalmap` → **Private** oder **Public** → **Create repository** (ohne README, ohne .gitignore).
2. **Projekt hochladen.** Im entpackten Projektordner:
   ```bash
   git init
   git add .
   git commit -m "HalalMap Stufe 1"
   git branch -M main
   git remote add origin https://github.com/DEIN-NAME/halalmap.git
   git push -u origin main
   ```
   Wichtig: `.github/workflows/build-apk.yml` muss mit hochgeladen werden (der Ordner beginnt mit einem Punkt).
3. Fertig. Der Push startet den Build automatisch.

## APK herunterladen

1. Im Repository auf **Actions** → links **HalalMap APK bauen** → den obersten Lauf öffnen.
2. Warten, bis alle Häkchen grün sind (erster Lauf ca. 5–8 Minuten, danach schneller durch den Cache).
3. Unten unter **Artifacts** auf **halalmap-debug-apk** klicken → ZIP herunterladen → entpacken → `app-debug.apk` ist die installierbare Datei.
4. Auf dem Android-Handy installieren: Datei öffnen, „Installation aus unbekannten Quellen“ für den Dateimanager erlauben, installieren.

Die Debug-APK ist voll funktionsfähig, aber größer als eine Release-Version und nicht für den Play Store gedacht.

## Ohne Kommandozeile hochladen

Falls `git` nicht eingerichtet ist: im Repository **Add file → Upload files**, den kompletten entpackten Ordner hineinziehen. GitHub übernimmt die Ordnerstruktur. Der Ordner `.github` muss mit dabei sein, sonst fehlt der Workflow.

## Release-AAB für den Play Store (optional)

Im Workflow-Lauf **Run workflow** → `build_release` anhaken. Vorher diese Secrets im Repository hinterlegen (**Settings → Secrets and variables → Actions**):

| Secret | Inhalt |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Keystore-Datei als Base64: `base64 -w0 upload-keystore.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | Passwort des Keystores |
| `ANDROID_KEY_ALIAS` | Alias, z. B. `upload` |
| `ANDROID_KEY_PASSWORD` | Passwort des Schlüssels |

Keystore erzeugen (einmalig, Datei und Passwörter sicher aufbewahren – ohne sie sind keine Updates möglich):

```bash
keytool -genkey -v -keystore upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

Außerdem muss `app/android/app/build.gradle.kts` die Signatur aus `android/key.properties` lesen. Das ist im Flutter-Template noch nicht eingebaut; die Anleitung dafür steht in `docs/PLAYSTORE.md` (Schritte 3 und 4).

## Web-Demo veröffentlichen (optional, öffentlich)

Im Workflow-Lauf **Run workflow** → `deploy_pages` anhaken. Danach ist die App unter `https://DEIN-NAME.github.io/halalmap/` im Browser erreichbar – **öffentlich für jeden mit dem Link**. Vorher im Repository unter **Settings → Pages** als Quelle „GitHub Actions“ auswählen. Ohne diesen Haken wird nichts veröffentlicht.

## Wenn der Build fehlschlägt

| Meldung | Lösung |
| --- | --- |
| `flutter pub get` schlägt fehl | `pubspec.lock` mit hochladen, nicht nur `pubspec.yaml` |
| `flutter analyze` bricht ab | Hinweise sind im Workflow nicht fatal (`--no-fatal-infos`); echte Fehler beheben |
| Kein Artifact sichtbar | Der Job ist rot: Log öffnen, Fehlerzeile lesen; meist fehlt der Ordner `app/` im Repository |
| Signaturfehler beim Release | Secrets prüfen, `key.properties` wird im Workflow erzeugt |
