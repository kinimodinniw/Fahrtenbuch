// Neueste Version zuerst. Bei jeder Änderung hier ergänzen UND die Version in sw.js erhöhen.
export const CHANGELOG = [
  { version: '1.4.0', datum: '2026-12-22', punkte: ['Tacho fotografieren: Kilometerstand, Tageskilometer und Bordcomputer-Wert werden aus dem Foto gelesen. Das Foto bleibt auf dem Gerät und wird danach verworfen.'] },
  { version: '1.3.0', datum: '2026-12-22', punkte: ['Verbrauchsdiagramm: Vergleich zwischen Sommer und Winter'] },
  { version: '1.2.0', datum: '2026-12-22', punkte: ['Langzeitmittelwert bei jedem Diagramm, als Linie eingezeichnet', 'Diagramme öffnen von vorn, 3D auf Knopfdruck', 'Tankstelle oder Sorte als Auswahlliste, häufigste zuerst', 'Letzter Preis je Liter auf der Startseite'] },
  { version: '1.1.0', datum: '2026-12-22', punkte: ['Verbrauchsdiagramm: durchschnittliche Differenz zwischen Bordcomputer und Realverbrauch', 'Fehler behoben: Zeitraum „Alle“ zeigte ein leeres Diagramm', 'Import überarbeitet: sichtbares Dateifeld, Fehlermeldung direkt im Fenster, Inhalt kann auch eingefügt werden'] },
  { version: '1.0.1', datum: '2026-12-22', punkte: ['Kennzeichen auf dem Titelbild unkenntlich gemacht'] },
  {
    version: '1.0.0', datum: '2026-12-22',
    punkte: [
      'Tankung mit drei Eingaben: Kilometerstand, Liter, Gesamtsumme. Strecke, Verbrauch und Literpreis rechnet die App.',
      'Sechs drehbare 3D-Diagramme mit Tabelle zu jedem Diagramm',
      'Kostenaufstellung für Fahrzeug, Ersatzteile und Reparaturen',
      'Darstellung hell, dunkel oder automatisch',
      'Sicherung exportieren und importieren, Tankungen als CSV für Numbers',
      'Läuft am Home-Bildschirm und ohne Internet',
    ],
  },
];
