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
| Schlachtung | ohne Betäubung / mit Betäubung / beides / kein Fleisch / leer = unbekannt. Ein anderer Wert wird gemeldet, das Feld bleibt dann unverändert. |
| Zertifikat, Zertifizierer, Zertifikat_Nr, Zertifikat_gueltig_bis | Zertifikatsangaben |
| Zertifikat_geprueft_von | wer das Zertifikat geprüft hat |
| Quelle, Quelle_URL | Herkunft der Angaben, z. B. OpenStreetMap mit Link |
| Oeffnungszeiten | `1:11:00-22:00,2:11:00-22:00,…` (0 = Sonntag) |
| Interne_Notizen | nur im Admin sichtbar |

Vor dem Import zeigt das Panel eine Vorschau: wie viele Zeilen neu, geändert, übersprungen oder Konflikt sind, jeweils mit Zeilennummer und Grund. Leere Zellen überschreiben keine vorhandenen Werte.

## Zuordnung: welche Zeile trifft welchen Standort

Der Reihe nach, die erste zutreffende Regel gewinnt:

1. **Standort-ID in der Spalte `Nr`.** Steht dort eine Nummer, zählt ausschließlich sie. Name, Adresse und Stadt dürfen dabei abweichen (Umbenennung, Umzug). Eine unbekannte Nummer ist ein Konflikt.
2. **Adresse:** Straße + Hausnummer und dieselbe Stadt oder dieselbe PLZ. Nur wenn genau ein Standort passt, wird geschrieben.
3. **Name + Stadt**, aber nur wenn keine Straße in der Zeile steht oder der gefundene Standort keine Straße hat. Weicht die Straße ab, ist das ein Konflikt.

Alles andere wird **nicht** geschrieben, sondern in der Vorschau als Konflikt mit Zeile und Grund gelistet, zum Beispiel:

- `Zeile 3 · Kette Testfiliale, Teststadt: Mehrere Standorte heißen "Kette Testfiliale" in Teststadt (IDs 16, 17), keiner hat die Adresse "Teststraße 9". Bitte die Standort-ID in die Spalte Nr schreiben.`
- `Zeile 5 · Einzel Testladen, Teststadt: Adresse weicht ab: Datei "Einzelweg 99, Teststadt", gespeichert "Einzelweg 3, Teststadt" (ID 21). Nichts geändert.`
- `Zeile 7: Standort-ID 999999 gibt es nicht.`

Der Grund für diese Strenge: Eine Kette kann zwei Filialen mit demselben Namen in einer Stadt haben. Eine Zuordnung nur über den Namen würde Zeiten, Fotos, Zertifikatsangaben oder Meldungen an den falschen Laden hängen, und niemand merkt es.

Bei einer Aktualisierung über die Spalte `Nr` dürfen die Koordinaten fehlen; dann bleiben die gespeicherten stehen. Beim Anlegen sind sie Pflicht.

Der Import legt nichts in der App an: neue Zeilen sind zunächst „Prüfung ausstehend“ und nicht veröffentlicht.

## Fotos als ZIP

- Bilder als JPG, PNG, WEBP, GIF oder BMP, je bis 4 MB. Das echte Format wird an den ersten Bytes erkannt: eine falsch benannte Datei wird richtig gespeichert, eine Datei, die kein Bild ist, wird abgelehnt.
- HEIC, AVIF, TIFF, PDF und SVG werden nicht übernommen und einzeln mit Grund gemeldet (iPhone-Fotos vorher als JPG exportieren).
- Zwei Modi: **Hinzufügen** (vorhandene Fotos bleiben) und **Ersetzen** (vorhandene Fotos der zugeordneten Läden werden gelöscht).
- Vor dem Import zeigt das Panel eine **Vorschau**: wie viele Läden betroffen sind, wie viele neue Fotos dazukommen und wie viele vorhandene Fotos ersetzt würden. Erst danach startet der Import.
- Sicherheit beim Ersetzen: Ein Laden wird nur angefasst, wenn **alle** seine Dateien gültig sind. Scheitert eine Datei (Format, Größe, Inhalt), bleibt der Laden samt alten Fotos unverändert und der Grund steht im Bericht. Neue Fotos werden zuerst gespeichert und verknüpft, erst danach werden die alten gelöscht; schlägt das Speichern fehl, wird zurückgerollt und die alten Fotos bleiben stehen.
- Zuordnung in dieser Reihenfolge:
  1. Tabelle `fotos.xlsx` oder `fotos.csv` im ZIP mit den Spalten **Datei** und **Standort** (Standort-Nummer, oder `Name|Stadt`, oder Name).
  2. Dateiname beginnt mit der Standort-Nummer: `12-foto.jpg`.
  3. Dateiname entspricht dem Standortnamen (ohne Endung), aber nur wenn genau ein Standort so heißt.
- Nach dem Import zeigt das Panel jede Datei mit Ergebnis: hinzugefügt, ersetzt oder nicht übernommen – mit Grund (Format, Größe, kein Standort, mehrdeutiger Name, kein gültiges Bild). Nicht zuordenbare oder mehrdeutige Bilder werden nur aufgelistet, es wird nichts geraten. Bei zwei Filialen gleichen Namens heißt es dann ausdrücklich „mehrere Standorte heißen …“.

## Farben

Unter **Einstellungen → Farben** stehen zwei Farben: die der App und die des Admin-Panels. Beide als `#RRGGBB`, mit sieben Vorgaben. Das Panel zeigt den Kontrast zu Weiß und zu dunklem Grund an und warnt unter 4,5:1; die Textfarbe auf der Farbe wird automatisch gewählt. In der App gilt die Farbe hell und dunkel; ist sie zu dunkel für den Dunkelmodus, wird sie dort aufgehellt.

## Grenzen

- Kein Import von Bewertungen oder fremden Texten.
- Fotos aus Google Maps oder anderen Portalen dürfen nicht übernommen werden; eigene Fotos oder Fotos mit Erlaubnis des Betriebs verwenden.
