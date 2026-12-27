import type { LyricsStatus } from '../types'

export const pt = {
  status: { idle: '', loading: '', synced: '', unsynced: 'Esta letra não tem tempo marcado', missing: 'Sem letra para esta faixa', offline: 'Sem conexão. Tentando de novo' } satisfies Record<LyricsStatus, string>,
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
  noShift: 'No tempo', before: '{n} s antes', after: '{n} s depois', reload: 'Buscar a letra de novo',
  language: 'Idioma', boot: 'Abrir junto com o Windows', bootHint: 'Fica na bandeja, perto do relógio', visible: 'Mostrar a letra na tela', visibleHint: 'Também dá para alternar pela bandeja',
  cache: 'Letras salvas neste PC', cacheCount: (n: number) => (n === 1 ? '1 música, pronta sem internet' : n ? `${n.toLocaleString('pt-BR')} músicas, prontas sem internet` : 'Nenhuma por enquanto'),
  cacheConfirm: 'As letras serão baixadas de novo quando tocarem.', erase: 'Apagar letras', eraseAll: 'Apagar tudo', keep: 'Manter',
  saved: 'Tudo salvo', live: 'Mudanças valem na hora', undo: 'Desfazer', close: 'Fechar', minimize: 'Minimizar',
  nothing: 'Nada tocando', nothingHint: 'Dê play em uma música para ver a letra dela aqui', sections: 'Seções', preview: 'Prévia na área de trabalho', adjust: 'Ajustes',
  words: ['a', 'cidade', 'muda', 'de', 'tom'],
  update: {
    version: 'Versão', to: (version: string) => `Atualizar para ${version}`, check: 'Procurar atualização', latest: 'Você já tem a versão mais recente', checking: 'Procurando',
    downloading: 'Baixando', failed: 'Não deu certo. Tente de novo daqui a pouco', hint: 'O app avisa quando sair uma nova', restarts: 'O app fecha e abre sozinho',
  },
  tray: { settings: 'Configurações', toggle: 'Mostrar ou esconder a letra', quit: 'Sair' },
  fatal: (detail?: string) => `O serviço de letras não abriu${detail ? `: ${detail}` : ''}`,
}
