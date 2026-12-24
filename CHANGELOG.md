## 1.7.0 – 20.12.2026

- **Offline:** Die App speichert die zuletzt geladenen Daten und zeigt sie sofort beim Start, auch ohne Netz, mit dem Hinweis „Offline – gespeicherte Daten vom …“. Die Demo-Daten erscheinen nur noch, wenn nie etwas vom Server geladen wurde.
- **Weniger Serverlast, App:** Gespeicherte Daten gelten 15 Minuten; in der Zeit fragt die App den Server nicht nach Konfiguration und Standorten. Danach fragt sie mit ETag, unveränderte Daten kommen als 304 ohne Inhalt. Die Detailansicht nutzt frische Listendaten statt eines eigenen Abrufs. Statistik-Ereignisse gehen gebündelt (alle 30 s, ab 25 Stück oder beim Verlassen der App) statt einzeln; der Nutzungs-Ping höchstens einmal am Tag. Bilder werden auf dem Gerät zwischengespeichert.
- **Weniger Serverlast, Server:** `/config`, `/locations`, `/locations/:id` und `/ads` werden 30 s im Arbeitsspeicher gehalten und bei jeder Änderung im Admin-Panel sofort verworfen. ETag mit Antwort 304, gzip-Komprimierung (Standortliste etwa 85 % kleiner), Bilder unter `/uploads/` mit 30 Tagen Cache-Dauer.

## 1.6.0 – 20.12.2026

- Neue Angabe **Schlachtung** je Standort: ohne Betäubung, mit Betäubung, beides im Angebot, kein Fleisch oder unbekannt. Im Admin-Editor auswählbar, in CSV/Excel als Spalte `Schlachtung` im- und exportierbar (unbekannte Werte werden im Import-Bericht genannt).
- Öffentliche API: `halal.slaughterMethod` im Standort, Filter `slaughter=unstunned` und `issuer=<Zertifizierungsstelle>` (nur öffentliche Zertifikate).
- App: Detailansicht zeigt die Schlachtung; Filter „Nur ohne Betäubung geschlachtet“ und Auswahl „Zertifiziert von“ mit allen Stellen aus den geladenen Daten. Texte in DE/EN/AR/FR.
- Demo-Daten zeigen Beispiele für alle Schlachtarten und eine zweite Demo-Prüfstelle.

## 1.5.2 – 20.12.2026 (App)

- Server-Adresse kommt jetzt aus dem Build (`--dart-define=API_BASE_URL=…`). Vorher konnte eine normale Release-App gar keinen Server erreichen und zeigte nur Demo-Daten. In GitHub Actions kommt der Wert aus der Repository-Variable `API_BASE_URL`; der Release-Build bricht ohne sie ab.
- Android-Release wird mit dem Upload-Schlüssel aus `android/key.properties` signiert statt mit dem Debug-Schlüssel.
- Push: Plattform wird richtig gemeldet (iOS/Android), ein erneuerter Gerätetoken wird beim Server neu angemeldet, Fehler beim Ändern oder Abmelden werden erkannt; kennt der Server das Gerät nicht mehr, meldet die App es neu an.
- Push: Der Standort geht nur auf etwa 1 km gerundet an den Server. Einwilligungstext (DE/EN/AR/FR) und iOS-Standorttext nennen das jetzt offen.
- Favoriten-Knopf: kein Debug-Fehler mehr durch eine Future in `setState`. Routenansicht: kein Fehler mehr, wenn sie vor der Antwort geschlossen wird.
- iOS-Anzeigename einheitlich „HalalMap“.

## 1.5.1 – 17.12.2026 (nur Server und Admin-Panel, App bleibt 1.5.0)

- Ersetzen-Modus beim Foto-Import abgesichert: Ein Laden wird nur ersetzt, wenn alle seine Dateien gültig sind. Scheitert eine Datei, bleibt der Laden samt alten Fotos unverändert, und der Bericht nennt den Grund.
- Neue Fotos werden zuerst gespeichert und verknüpft, erst danach werden die alten gelöscht. Bei einem Schreibfehler wird zurückgerollt; die alten Fotos bleiben erhalten.
- Vorschau vor dem Import: Zahl der betroffenen Läden, der neuen Fotos und der zu ersetzenden Fotos, dazu die Liste der Läden und der nicht übernommenen Dateien.
- Tests: ein Bild gelingt und ein zweites desselben Ladens scheitert; Schreibfehler nach gültiger Zuordnung; Vorschau ändert nichts; sauberes Ersetzen.

## 1.5.0 – 17.12.2026

- Fotos im Sammelimport: Dateiname = Name des Ladens wird automatisch zugeordnet, dazu weiterhin Standort-Nummer im Dateinamen oder Tabelle fotos.xlsx/csv. Zwei Modi: "hinzufügen" (vorhandene Fotos bleiben) und "ersetzen" (vorhandene Fotos des Ladens werden vorher gelöscht).
- Formate: JPG, PNG, WEBP, GIF und BMP. Das echte Format wird an den ersten Bytes erkannt, falsch benannte Dateien werden richtig gespeichert, fremde Inhalte abgelehnt. HEIC, AVIF, TIFF, PDF und SVG werden mit klarem Grund gemeldet.
- Bericht je Datei: hinzugefügt, ersetzt oder nicht übernommen mit Grund (Format, Größe, kein Standort, mehrdeutiger Name, kein gültiges Bild). Das Admin-Panel zeigt die Liste direkt nach dem Import.
- Farbe der App im Admin einstellbar (Einstellungen → Farben), inklusive Vorgaben und Kontrastanzeige. Die Textfarbe auf der Farbe wird automatisch lesbar gewählt, im Dunkelmodus wird eine zu dunkle Farbe aufgehellt.
- Farbe des Admin-Panels getrennt einstellbar; sie greift sofort, hell und dunkel.

## 1.4.1 – 17.12.2026 (nur Server und Admin-Panel, App bleibt 1.4.0)

- Excel- und CSV-Import ordnet Zeilen jetzt eindeutig zu: zuerst über die Standort-ID (Spalte "Nr"), dann über Straße + Hausnummer und Stadt oder PLZ, zuletzt über Name + Stadt und nur ohne Adressabweichung. Mehrdeutige Treffer und abweichende Adressen werden als Konflikt mit Zeile und Grund in der Vorschau gemeldet und nicht geschrieben.
- Grund: Zwei Filialen einer Kette können in derselben Stadt denselben Namen haben; eine Zuordnung nur über den Namen hätte Zeiten, Fotos, Zertifikate oder Meldungen an den falschen Standort gehängt.
- CSV-Export enthält jetzt ebenfalls die Spalte Nr; Zertifikat_Nr wird mit exportiert und importiert.
- Aktualisierung über die Standort-ID braucht keine Koordinaten mehr; gespeicherte Koordinaten bleiben dann stehen.
- Foto-ZIP: mehrdeutige Dateinamen werden gemeldet statt einem der Standorte zugeordnet.
- Tests: zwei Filialen gleichen Namens in einer Stadt, Adressabweichung, unbekannte ID, Wiederimport des eigenen Exports.
- Admin-Seite "Geschäfte": neue Spalte "Schnellansicht" (gesamt und letzte 30 Tage) je Standort, gleiche Definition wie in der Statistik (Öffnen der Kurzansicht über den Pin, nur mit Einwilligung gezählt, nicht öffentlich). Statistik-Kachel von "Pin-Klicks" in "Schnellansichten" umbenannt.

## 1.4.0 – 17.12.2026

- Quelle je Standort: Feld für Herkunft (OpenStreetMap, Website, Telefonat, Besuch, Betreiber bestätigt, App-Meldung) und optionaler Quell-Link. Im Admin sichtbar und in der App unter der Adresse als "Quelle: …".
- Meldungen aus der App sind jetzt Tickets mit Art: geschlossen, Änderung, neu eröffnet, fehlt noch. Im Admin mit Status (neu, in Arbeit, erledigt, abgelehnt), interner Notiz und Export. Aus einer Meldung "neu" oder "fehlt noch" lässt sich mit einem Klick ein Standort-Entwurf anlegen.
- Zertifikate: Feld "Zertifikat geprüft von"; die App zeigt Prüfer und Gültigkeit beim Zertifikat.
- Fotos: Anzeige in der Detailseite; Import als ZIP (Dateiname mit Standort-Nummer, Tabelle fotos.xlsx/fotos.csv oder Standortname), nicht zuordenbare Bilder werden nur gemeldet.
- Admin: neue Seite "Geschäfte" mit allen Standorten, Quelle, Zertifikat, Fotoanzahl, offenen Meldungen und Filtern.
- Excel statt nur CSV: Export als .xlsx (Standorte und Meldungen), Import als .xlsx mit Vorschau. Neue Spalten Quelle, Quelle_URL, Zertifikat_geprueft_von.
- Server: Ticket-System (Tabelle tickets, alte Meldungen werden übernommen), öffentliche Schnittstelle POST /api/v1/tickets, XLSX- und ZIP-Verarbeitung ohne zusätzliche Abhängigkeiten.

## 1.3.0 – 13.12.2026

- Server-Adresse ist in der App nicht mehr sichtbar und nicht wirksam. Nur ein Build mit --dart-define=DEV_SERVER_OVERRIDE=true blendet sie wieder ein; gespeicherte alte Adressen werden in normalen Builds ignoriert. Demo-Daten bleiben der Rückfall.
- Werbe-Popup ist Pflicht, wenn es im Admin eingeschaltet ist: kein dauerhafter Aus-Schalter in der App, weiterhin schließbar. Nutzungszahlen bleiben freiwillig.
- Kontaktadresse ist antippbar und öffnet das E-Mail-Programm.
- Routenansicht ohne Admin-Hinweis; ohne Routendienst steht dort kurz "Luftlinie" als Beschriftung der Strecke.
- Schnellansichten je Standort (Kurzansicht über den Karten-Pin) nur im Admin-Panel, an einer Stelle in der App gezählt, nicht in der App sichtbar und nicht in der öffentlichen Schnittstelle.
- Kartenkompass über den Kartenknöpfen: Nadel zeigt die tatsächliche Kartendrehung an, ein Tippen richtet die Karte wieder nach Norden aus.
- Straßenroute in der App: Die App fragt den eigenen Server, der Server den eingetragenen Routendienst (OSRM oder OpenRouteService). Der Anbieter-Schlüssel bleibt serverseitig, wird nie an die App ausgeliefert und ist aus Sicherungen ausgenommen. Ohne eingetragenen Dienst bleibt es bei der Luftlinie mit klarem Hinweis; der Knopf "In Karten-App öffnen" bleibt.
- Admin: Anbieter, Adresse und Schlüssel des Routendienstes einstellbar.

## 1.2.0 – 13.12.2026

- Kartenhinweis (OpenStreetMap) dauerhaft unten links, nicht mehr von den Kartenknöpfen verdeckt; flutter_map-Logo entfernt.
- Einführung beim ersten Start: Vorstellung, Sprache, Darstellung, Standort und Meldungen getrennt und freiwillig, Wahl für anonyme Nutzungszahlen.
- Sprachen: Arabisch als Ausgangssprache, dazu Englisch, Deutsch und neu Französisch (überall in der App, inklusive Wochentage).
- Standort: Wenn die Freigabe schon erteilt ist, zentriert die App beim Start ohne Systemdialog; sonst Stadtwahl.
- Route: eigener Routenbildschirm in der App. Ohne eingetragenen Routendienst nur Luftlinie mit klarem Hinweis, keine erfundenen Fahrzeiten.
- Datenschutz: Nutzungszahlen (zufällige App-Kennung, keine Werbe-ID) nur nach Zustimmung; ohne Zustimmung sendet die App keine Ereignisse. Texte unterscheiden ausdrücklich Karten-Nutzung auf dem Gerät von optionalen Online-Funktionen (Meldungen, Werbung, Route), die Koordinaten übertragen.
- Einstellungen: Französisch, Cookies/Speicher, Zustimmung zu anonymen Zahlen, Einführung erneut anzeigen.
- Admin: Vorschau der Anzeige wie in der App, getrennt gezählt (keine Anzeige), Statistik mit Geräten und Vorschauen je Kampagne, Feld für einen optionalen Routendienst.

