# Insignia B

Tankbuch und Kostenübersicht als Web-App. Reines HTML, CSS und JavaScript, kein Build-Schritt.

Einzutragen sind Kilometerstand, Liter und Gesamtsumme. Strecke, Verbrauch, Literpreis, Mittelwerte und Summen rechnet die App.

## Veröffentlichen mit GitHub Pages

1. Auf GitHub ein neues Repository anlegen, z. B. `insignia`.
2. **Add file → Upload files → choose your files**: alle Dateien dieses Ordners auswählen, dann **Commit changes**.
3. **Settings → Pages**: Source „Deploy from a branch“, Branch `main`, Ordner `/ (root)`, **Save**.
4. Nach kurzer Zeit läuft die App unter `https://<benutzername>.github.io/insignia/`.
5. Am iPhone in Safari öffnen, **Teilen → Zum Home-Bildschirm**. Erst dort die Daten importieren: Die App am Home-Bildschirm hat einen eigenen Speicher.

## Daten

Einträge liegen nur im Browser des jeweiligen Geräts, nie in diesem Repository. **Keine Sicherungsdatei (`Insignia-*.json`) hier hochladen**, sie enthält Fahrgestellnummer und Kosten.

Regelmäßig unter Einstellungen → Sicherung exportieren.

## Neue Version

1. Eintrag in `changelog.js` ergänzen.
2. `VERSION` in `sw.js` erhöhen. Ohne diesen Schritt zeigen Geräte weiter die alte Fassung.

## Aufbau

| Datei | Inhalt |
|---|---|
| `calc.js` | alle Berechnungen |
| `speicher.js` | Speichern, Import prüfen |
| `diagramm3d.js` | 3D-Diagramme |
| `app.js` | Seiten und Formulare |
| `titelbild.jpg` | Titelbild (durch gleichnamige Datei ersetzbar) |

Verwendet [three.js](https://threejs.org) (MIT), [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache 2.0) und die Schrift Barlow (OFL); Lizenzen liegen bei.
