# Externe Dienste und laufende Kosten

## Dienste in Stufe 1

| Dienst | Zweck | Kosten | Anmerkung |
| --- | --- | --- | --- |
| OpenStreetMap-Kacheln (`tile.openstreetmap.org`) | Kartenanzeige in App und Admin-Panel | kostenlos | Fair-Use-Grenzen beachten: keine Massenabfragen, eigener User-Agent gesetzt. Für hohe Last eigener Kachelserver oder kostenloser Anbieter wie Carto/MapTiler mit API-Key. Kachel-URL ist in den Einstellungen austauschbar. |
| OpenStreetMap Nominatim | Adresssuche im Admin-Panel | kostenlos | max. ca. 1 Anfrage pro Sekunde, nur für die interne Adresssuche genutzt |
| Leaflet (lokal eingebunden) | Kartenbibliothek im Admin-Panel | kostenlos | keine CDN-Abhängigkeit |
| flutter_map + latlong2 | Kartenbibliothek in der App | kostenlos | Open-Source-Pakete |
| Google Maps / Apple Maps | nur beim Klick auf „Route starten“ | kostenlos | es wird ein Link an die installierte Karten-App übergeben, keine API, keine Kosten |
| Server (eigene Wahl) | Backend, Datenbank, Bilder | ca. 5–10 €/Monat | 1 vCPU / 1 GB RAM genügt für den Start; z. B. Hetzner CX22, Netcup VPS, Railway, Fly.io |
| Domain | API-Adresse | ca. 1–2 €/Monat | optional, technisch nicht zwingend |
| TLS-Zertifikat | HTTPS | kostenlos | Let's Encrypt über Caddy/nginx |

## Was bewusst nicht verwendet wird

- **Keine Google-Maps-API** (kostenpflichtig ab bestimmten Aufrufzahlen).
- **Keine Werbenetzwerke**, kein Tracking-SDK, keine Analytics-Dienste.
- **Keine kostenpflichtige Push-Infrastruktur** – Stufe 2 nutzt Firebase Cloud Messaging (kostenlos, ohne Begrenzung der Gerätezahl) oder einen eigenen Web-Push-Endpunkt.
- **Keine Nutzerkonten in der App**, daher keine Datenbankkosten pro Nutzer.

## Dienste in Stufe 2

| Dienst | Zweck | Kosten | Anmerkung |
| --- | --- | --- | --- |
| Firebase Cloud Messaging | Push an Android und iOS | kostenlos | kein Limit bei der Gerätezahl, Anleitung in `docs/PUSH-SETUP.md` |
| Eigener PDF-Erzeuger | Sponsoren-Nachweise | kostenlos | im Server enthalten, keine Bibliothek, kein Dienst |
| CSV-Export | Berichte | kostenlos | in Excel/LibreOffice direkt öffnbar |

## Kosten für Stufe 2 (Schätzung, noch nicht umgesetzt)

| Posten | Kosten |
| --- | --- |
| Firebase Cloud Messaging | kostenlos |
| Objektspeicher für viele Bilder (z. B. Hetzner Storage Box, Cloudflare R2) | ab ca. 1–5 €/Monat |
| Play-Store-Konto (einmalig) | 25 USD |
| Apple Developer Program (für iOS) | 99 USD/Jahr |

## Datenschutz-Hinweise

- Standortdaten der App bleiben auf dem Gerät; es werden keine Koordinaten an den Server übertragen.
- Die Kartenkacheln kommen von OpenStreetMap; dabei wird die IP-Adresse an den Kachelserver übertragen. Das steht in der Datenschutzerklärung und ist bei einem eigenen Kachelserver vermeidbar.
- Das Admin-Panel protokolliert Anmeldungen und Datenänderungen (E-Mail des Kontos, Aktion, Zeitpunkt) – erforderlich für Nachvollziehbarkeit, kein Tracking von App-Nutzern.
