import type { pt } from './pt'

export const de: typeof pt = {
  status: { idle: '', loading: '', synced: '', unsynced: 'Dieser Songtext hat keine Zeitangaben', missing: 'Kein Songtext für diesen Titel', offline: 'Offline. Neuer Versuch läuft' },
  tabs: { style: 'Stil', colors: 'Farben', place: 'Position', rhythm: 'Timing', app: 'App' },
  modes: {
    minimal: ['Minimal', 'Nur die aktuelle Zeile'], detailed: ['Details', 'Zeile, Interpret und Titel'], context: ['Kontext', 'Zwei Zeilen davor und danach'],
    karaoke: ['Karaoke', 'Färbt sich zum Gesang'], kinetic: ['Kinetisch', 'Jede Zeile ein Poster'], terminal: ['Terminal', 'Anzeige mit Uhr'],
  },
  size: 'Größe', background: 'Hintergrund', clear: 'Transparent', dark: 'Dunkle Bühne', theme: 'Design', day: 'Hell', night: 'Dunkel',
  colorFrom: 'Quelle der Akzentfarbe',
  colorSources: {
    cover: ['Cover', 'Das Cover gibt die Farbe vor', 'Die Hervorhebung im Songtext und dieses Fenster passen sich dem aktuellen Album an.'],
    desktop: ['Desktop', 'Dein Hintergrund gibt die Farbe vor', 'Die kräftigste Farbe deines Desktophintergrunds wird zur Akzentfarbe. Das klappt auch mit animierten Hintergründen.'],
    fixed: ['Feste Farbe', 'Du wählst die Farbe', 'Die Akzentfarbe bleibt bei jedem Song gleich.'],
  },
  inUse: 'Aktiv', ownColor: 'Andere Farbe wählen', textColor: 'Textfarbe', shadow: 'Textschatten', shadowHint: 'Hilft beim Lesen auf hellem Hintergrund',
  accents: ['Gelb', 'Rosa', 'Blau', 'Warmweiß'],
  placeTitle: 'In der Vorschau verschieben', placeText: 'Zieh den Songtext an die gewünschte Stelle oder tippe auf den Bildschirm. Jeder Stil merkt sich seine Position.',
  rows: ['Oben', 'Mitte', 'Unten'], columns: ['links', 'mittig', 'rechts'], monitor: 'Bildschirm', mainMonitor: 'Hauptbildschirm',
  snap: 'An Rändern einrasten', snapHint: 'Rastet nahe den Ecken und der Mitte ein', top: 'Immer im Vordergrund', topHint: 'Gilt nur für diesen Stil',
  through: 'Mausklicks durchlassen', throughHint: 'Schalte das aus, um den Songtext direkt auf dem Bildschirm zu verschieben',
  onTime: 'Songtext passt zum Gesang', early: 'Songtext kommt zu früh', late: 'Songtext kommt zu spät', voice: 'Gesang', lyric: 'Songtext',
  byWord: 'Wort für Wort', byWordHint: 'Karaoke und Kinetisch', byPhrase: 'Ganze Zeile', byPhraseHint: 'Minimal, Details, Kontext und Terminal',
  noShift: 'Synchron', before: '{n} s früher', after: '{n} s später', reload: 'Songtext erneut suchen',
  language: 'Sprache', boot: 'Mit Windows starten', bootHint: 'Das Symbol bleibt im Infobereich neben der Uhr', visible: 'Songtext anzeigen', visibleHint: 'Geht auch über das Symbol im Infobereich',
  cache: 'Songtexte auf diesem PC', cacheCount: (n) => (n === 1 ? '1 Song offline verfügbar' : n ? `${n.toLocaleString('de')} Songs offline verfügbar` : 'Noch keine'),
  cacheConfirm: 'Beim nächsten Abspielen werden die Songtexte erneut geladen.', erase: 'Songtexte löschen', eraseAll: 'Alle löschen', keep: 'Behalten',
  saved: 'Alles gespeichert', live: 'Änderungen gelten sofort', undo: 'Rückgängig', close: 'Schließen', minimize: 'Minimieren',
  nothing: 'Gerade läuft nichts', nothingHint: 'Spiel einen Song ab, um hier den Songtext zu sehen', sections: 'Bereiche', preview: 'Desktopvorschau', adjust: 'Einstellungen',
  words: ['die', 'Stadt', 'singt', 'im', 'Takt'],
  update: {
    version: 'Version', to: (version) => `Auf ${version} aktualisieren`, check: 'Nach Updates suchen', latest: 'Du hast schon die neueste Version', checking: 'Suche läuft',
    downloading: 'Wird geladen', failed: 'Das hat nicht geklappt. Versuch es später noch mal', hint: 'Du bekommst Bescheid, wenn es eine neue gibt', restarts: 'Die App schließt und öffnet sich von selbst',
  },
  tray: { settings: 'Einstellungen', toggle: 'Songtext ein- oder ausblenden', quit: 'Beenden' },
  fatal: (detail) => `Der Songtextdienst konnte nicht gestartet werden${detail ? `: ${detail}` : ''}`,
}
