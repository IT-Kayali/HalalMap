# Standorte und Fotos per Excel und ZIP importieren

Im Admin-Panel unter **Geschäfte** (oder **Standorte**) stehen vier Knöpfe: Excel exportieren, Excel importieren, Fotos als ZIP, dazu weiterhin CSV.

## Excel-Datei

- Blattname **Standorte** (beim Import wird auch ein anders benanntes Blatt gelesen).
- Pflichtspalten: **Name** und **Stadt**.
- Alle weiteren Spalten sind freiwillig. Beim Export entsteht genau diese Vorlage.

| Spalte | Bedeutung |
| --- | --- |
| Name, Stadt, Land, Strasse, PLZ | Basisdaten |
| Kategorie | Schlüssel (`restaurant`, `imbiss`, `metzgeri` …) oder deutscher Name, auch mit ae/oe/ue |
| Breitengrad, Laengengrad | Pflicht für einen brauchbaren Eintrag |
| Telefon, Website, Kueche, Beschreibung | Kontakt und Text |
| Pruefstatus | Prüfung ausstehend / Geprüft / Erneute Prüfung / Deaktiviert |
| Letzte_Pruefung, Naechste_Pruefung | Datum JJJJ-MM-TT |
| Alkohol, Schweinefleisch | ja / nein / leer = unbekannt |
| Zertifikat, Zertifizierer, Zertifikat_Nr, Zertifikat_gueltig_bis | Zertifikatsangaben |
| Zertifikat_geprueft_von | wer das Zertifikat geprüft hat |
| Quelle, Quelle_URL | Herkunft der Angaben, z. B. OpenStreetMap mit Link |
| Oeffnungszeiten | `1:11:00-22:00,2:11:00-22:00,…` (0 = Sonntag) |
| Interne_Notizen | nur im Admin sichtbar |

Vor dem Import zeigt das Panel eine Vorschau: wie viele Zeilen neu, geändert oder übersprungen werden, mit Zeilennummer und Grund. Gleicher Name und gleiche Stadt aktualisieren eine vorhandene Zeile; leere Zellen überschreiben keine vorhandenen Werte.

Der Import legt nichts in der App an: neue Zeilen sind zunächst „Prüfung ausstehend“ und nicht veröffentlicht.

## Fotos als ZIP

- Bilder als JPG, PNG, WEBP oder GIF, je bis 4 MB.
- Zuordnung in dieser Reihenfolge:
  1. Tabelle `fotos.xlsx` oder `fotos.csv` im ZIP mit den Spalten **Datei** und **Standort** (Name oder `Name|Stadt`, oder die Standort-Nummer).
  2. Dateiname beginnt mit der Standort-Nummer: `12-foto.jpg`.
  3. Dateiname entspricht dem Standortnamen (ohne Endung).
- Nicht zuordenbare Bilder werden nur aufgelistet, es wird nichts geraten.

## Grenzen

- Kein Import von Bewertungen oder fremden Texten.
- Fotos aus Google Maps oder anderen Portalen dürfen nicht übernommen werden; eigene Fotos oder Fotos mit Erlaubnis des Betriebs verwenden.
