import type { Language, LyricsStatus } from './types'

const pt = {
  status: { idle: '', loading: '', synced: '', unsynced: 'Esta letra não tem tempo marcado', missing: 'Sem letra para esta faixa', offline: 'Sem conexão. Tentando de novo' } as Record<LyricsStatus, string>,
  tabs: { style: 'Estilo', colors: 'Cores', place: 'Lugar', rhythm: 'Ritmo', app: 'App' },
  modes: {
    minimal: ['Mínimo', 'Só a frase atual'], detailed: ['Detalhado', 'Frase, artista e faixa'], context: ['Contexto', 'Duas antes, duas depois'],
    karaoke: ['Karaokê', 'Preenche com a voz'], kinetic: ['Cinético', 'Cada frase, um pôster'], terminal: ['Terminal', 'Painel com relógio'],
  },
  size: 'Tamanho', background: 'Fundo', clear: 'Transparente', dark: 'Palco escuro', theme: 'Tema', day: 'Claro', night: 'Noturno',
  colorFrom: 'De onde vem a cor de destaque',
  colorSources: {
    cover: ['Capa', 'A capa escolhe a cor', 'O destaque da letra e esta janela acompanham o álbum que está tocando.'],
    desktop: ['Área de trabalho', 'Seu fundo escolhe a cor', 'O destaque acompanha a cor mais forte do seu papel de parede, mesmo quando ele é animado.'],
    fixed: ['Cor fixa', 'Você escolhe a cor', 'O destaque fica sempre igual, em qualquer música.'],
  },
  inUse: 'Em uso', ownColor: 'Escolher outra cor', textColor: 'Cor da letra', shadow: 'Sombra na letra', shadowHint: 'Ajuda a ler sobre fundos claros',
  accents: ['Amarelo', 'Rosa', 'Azul', 'Branco quente'],
  placeTitle: 'Arraste na prévia', placeText: 'Leve a letra para onde quiser ou toque em um ponto da tela. Cada estilo guarda o próprio lugar.',
  rows: ['Topo', 'Meio', 'Base'], columns: ['esquerda', 'centro', 'direita'], monitor: 'Monitor', mainMonitor: 'Principal',
  snap: 'Grudar nas bordas', snapHint: 'Encaixa perto dos cantos e do centro', top: 'Ficar por cima das janelas', topHint: 'Vale só para este estilo',
  through: 'Ignorar o mouse', throughHint: 'Desligue para arrastar a letra direto na tela',
  onTime: 'Letra no tempo da voz', early: 'A letra chega antes', late: 'A letra chega depois', voice: 'Voz', lyric: 'Letra',
  byWord: 'Palavra por palavra', byWordHint: 'Karaokê e Cinético', byPhrase: 'Frase inteira', byPhraseHint: 'Mínimo, Detalhado, Contexto e Terminal',
  noShift: 'No tempo', before: 'antes', after: 'depois', reload: 'Buscar a letra de novo',
  language: 'Idioma', boot: 'Abrir junto com o Windows', bootHint: 'Fica na bandeja, perto do relógio', visible: 'Mostrar a letra na tela', visibleHint: 'Também dá para alternar pela bandeja',
  cache: 'Letras salvas neste PC', cacheCount: (n: number) => (n === 1 ? '1 música, pronta sem internet' : n ? `${n} músicas, prontas sem internet` : 'Nenhuma por enquanto'),
  cacheConfirm: 'As letras serão baixadas de novo quando tocarem.', erase: 'Apagar letras', eraseAll: 'Apagar tudo', keep: 'Manter',
  saved: 'Tudo salvo', live: 'Mudanças valem na hora', undo: 'Desfazer', close: 'Fechar', minimize: 'Minimizar',
  nothing: 'Nada tocando', nothingHint: 'Dê play em uma música para ver a letra dela aqui', sections: 'Seções', preview: 'Prévia na área de trabalho', adjust: 'Ajustes',
  fatal: 'O serviço de letras não abriu',
}

const en: typeof pt = {
  status: { idle: '', loading: '', synced: '', unsynced: 'These lyrics have no timing', missing: 'No lyrics for this track', offline: 'Offline. Trying again' },
  tabs: { style: 'Style', colors: 'Colors', place: 'Place', rhythm: 'Timing', app: 'App' },
  modes: {
    minimal: ['Minimal', 'Just the current line'], detailed: ['Detailed', 'Line, artist and track'], context: ['Context', 'Two before, two after'],
    karaoke: ['Karaoke', 'Fills with the voice'], kinetic: ['Kinetic', 'Every line a poster'], terminal: ['Terminal', 'Panel with a clock'],
  },
  size: 'Size', background: 'Background', clear: 'Transparent', dark: 'Dark stage', theme: 'Theme', day: 'Light', night: 'Night',
  colorFrom: 'Where the highlight color comes from',
  colorSources: {
    cover: ['Cover', 'The cover picks the color', 'The highlight and this window follow the album that is playing.'],
    desktop: ['Desktop', 'The wallpaper picks the color', 'The highlight follows the strongest color of your wallpaper, even an animated one.'],
    fixed: ['Fixed', 'You pick the color', 'The highlight stays the same for every song.'],
  },
  inUse: 'In use', ownColor: 'Pick another color', textColor: 'Lyric color', shadow: 'Lyric shadow', shadowHint: 'Easier to read over light backgrounds',
  accents: ['Yellow', 'Pink', 'Blue', 'Warm white'],
  placeTitle: 'Drag in the preview', placeText: 'Move the lyrics anywhere, or tap a point on the screen. Each style keeps its own place.',
  rows: ['Top', 'Middle', 'Bottom'], columns: ['left', 'center', 'right'], monitor: 'Display', mainMonitor: 'Main',
  snap: 'Snap to edges', snapHint: 'Settles near corners and the center', top: 'Stay above windows', topHint: 'Only for this style',
  through: 'Ignore the mouse', throughHint: 'Turn off to drag the lyrics on the screen itself',
  onTime: 'Lyrics match the voice', early: 'Lyrics come early', late: 'Lyrics come late', voice: 'Voice', lyric: 'Lyrics',
  byWord: 'Word by word', byWordHint: 'Karaoke and Kinetic', byPhrase: 'Whole line', byPhraseHint: 'Minimal, Detailed, Context and Terminal',
  noShift: 'On time', before: 'early', after: 'late', reload: 'Search the lyrics again',
  language: 'Language', boot: 'Open with Windows', bootHint: 'Stays in the tray, near the clock', visible: 'Show lyrics on screen', visibleHint: 'You can also switch it from the tray',
  cache: 'Lyrics saved on this PC', cacheCount: (n) => (n === 1 ? '1 song, ready offline' : n ? `${n} songs, ready offline` : 'None yet'),
  cacheConfirm: 'Lyrics will be downloaded again when they play.', erase: 'Delete lyrics', eraseAll: 'Delete all', keep: 'Keep',
  saved: 'All saved', live: 'Changes apply right away', undo: 'Undo', close: 'Close', minimize: 'Minimize',
  nothing: 'Nothing playing', nothingHint: 'Play a song to see its lyrics here', sections: 'Sections', preview: 'Desktop preview', adjust: 'Settings',
  fatal: 'The lyrics service did not open',
}

export const strings = (language: Language) => (language === 'en' ? en : pt)
