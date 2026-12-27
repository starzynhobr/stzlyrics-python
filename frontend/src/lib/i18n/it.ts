import type { pt } from './pt'

export const it: typeof pt = {
  status: { idle: '', loading: '', synced: '', unsynced: 'Questo testo non è sincronizzato', missing: 'Testo non disponibile per questo brano', offline: 'Nessuna connessione. Riprovo' },
  tabs: { style: 'Stile', colors: 'Colori', place: 'Posizione', rhythm: 'Ritmo', app: 'App' },
  modes: {
    minimal: ['Minimo', 'Solo il verso attuale'], detailed: ['Dettagliato', 'Verso, artista e brano'], context: ['Contesto', 'Due versi prima e due dopo'],
    karaoke: ['Karaoke', 'Si colora a tempo con la voce'], kinetic: ['Cinetico', 'Un poster per ogni verso'], terminal: ['Terminale', 'Pannello con orologio'],
  },
  size: 'Dimensione', background: 'Sfondo', clear: 'Trasparente', dark: 'Palco scuro', theme: 'Tema', day: 'Chiaro', night: 'Scuro',
  colorFrom: 'Origine del colore in evidenza',
  colorSources: {
    cover: ['Copertina', 'Il colore lo sceglie la copertina', 'Il testo in evidenza e questa finestra riprendono il colore dell’album in ascolto.'],
    desktop: ['Desktop', 'Il colore lo sceglie lo sfondo', 'Il testo si illumina con il colore dominante dello sfondo del desktop, anche se è animato.'],
    fixed: ['Colore fisso', 'Scegli tu il colore', 'Il colore in evidenza resta lo stesso per tutti i brani.'],
  },
  inUse: 'In uso', ownColor: 'Scegli un altro colore', textColor: 'Colore del testo', shadow: 'Ombra del testo', shadowHint: 'Aiuta a leggere su sfondi chiari',
  accents: ['Giallo', 'Rosa', 'Blu', 'Bianco caldo'],
  placeTitle: 'Trascina nell’anteprima', placeText: 'Sposta il testo dove vuoi o tocca un punto sullo schermo. Ogni stile ricorda la sua posizione.',
  rows: ['In alto', 'Al centro', 'In basso'], columns: ['sinistra', 'centro', 'destra'], monitor: 'Schermo', mainMonitor: 'Principale',
  snap: 'Aggancia ai bordi', snapHint: 'Si allinea vicino agli angoli e al centro', top: 'Sempre in primo piano', topHint: 'Solo per questo stile',
  through: 'Ignora il mouse', throughHint: 'Disattiva per trascinare il testo sullo schermo',
  onTime: 'Testo a tempo con la voce', early: 'Il testo è in anticipo', late: 'Il testo è in ritardo', voice: 'Voce', lyric: 'Testo',
  byWord: 'Parola per parola', byWordHint: 'Karaoke e Cinetico', byPhrase: 'Verso intero', byPhraseHint: 'Minimo, Dettagliato, Contesto e Terminale',
  noShift: 'A tempo', before: '{n} s prima', after: '{n} s dopo', reload: 'Cerca di nuovo il testo',
  language: 'Lingua', boot: 'Avvia con Windows', bootHint: 'Resta nell’area di notifica, accanto all’orologio', visible: 'Mostra il testo sullo schermo', visibleHint: 'Puoi farlo anche dall’area di notifica',
  cache: 'Testi salvati su questo PC', cacheCount: (n) => (n === 1 ? '1 brano disponibile offline' : n ? `${n.toLocaleString('it')} brani disponibili offline` : 'Ancora nessuno'),
  cacheConfirm: 'I testi verranno scaricati di nuovo quando ascolterai i brani.', erase: 'Elimina testi', eraseAll: 'Elimina tutto', keep: 'Mantieni',
  saved: 'Tutto salvato', live: 'Le modifiche hanno effetto immediato', undo: 'Annulla', close: 'Chiudi', minimize: 'Riduci a icona',
  nothing: 'Nessun brano in ascolto', nothingHint: 'Avvia un brano per vedere qui il testo', sections: 'Sezioni', preview: 'Anteprima del desktop', adjust: 'Impostazioni',
  words: ['la', 'città', 'vive', 'di', 'musica'],
  update: {
    version: 'Versione', to: (version) => `Aggiorna alla ${version}`, check: 'Cerca aggiornamenti', latest: 'Hai già l’ultima versione', checking: 'Ricerca in corso',
    downloading: 'Download in corso', failed: 'Non ha funzionato. Riprova tra poco', hint: 'Ti avviseremo quando ne esce una nuova', restarts: 'L’app si chiude e si riapre da sola',
  },
  tray: { settings: 'Impostazioni', toggle: 'Mostra o nascondi il testo', quit: 'Esci' },
  fatal: (detail) => `Impossibile avviare il servizio di ricerca testi${detail ? `: ${detail}` : ''}`,
}
