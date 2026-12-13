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

