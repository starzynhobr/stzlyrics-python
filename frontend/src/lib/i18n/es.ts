import type { pt } from './pt'

export const es: typeof pt = {
  status: { idle: '', loading: '', synced: '', unsynced: 'Esta letra no está sincronizada', missing: 'No hay letra para esta canción', offline: 'Sin conexión. Reintentando' },
  tabs: { style: 'Estilo', colors: 'Colores', place: 'Posición', rhythm: 'Ritmo', app: 'App' },
  modes: {
    minimal: ['Mínimo', 'Solo la línea actual'], detailed: ['Detallado', 'Línea, artista y canción'], context: ['Contexto', 'Dos antes y dos después'],
    karaoke: ['Karaoke', 'Se llena al cantar'], kinetic: ['Cinético', 'Cada línea, un cartel'], terminal: ['Terminal', 'Panel con reloj'],
  },
  size: 'Tamaño', background: 'Fondo', clear: 'Transparente', dark: 'Escenario oscuro', theme: 'Tema', day: 'Claro', night: 'Oscuro',
  colorFrom: 'Origen del color de resaltado',
  colorSources: {
    cover: ['Portada', 'La portada elige el color', 'La letra y esta ventana toman el color del álbum que suena.'],
    desktop: ['Escritorio', 'Tu fondo elige el color', 'La letra se resalta con el color dominante de tu fondo de pantalla, incluso si es animado.'],
    fixed: ['Color fijo', 'Tú eliges el color', 'El resaltado mantiene el mismo color en todas las canciones.'],
  },
  inUse: 'En uso', ownColor: 'Elegir otro color', textColor: 'Color de la letra', shadow: 'Sombra de la letra', shadowHint: 'Facilita la lectura sobre fondos claros',
  accents: ['Amarillo', 'Rosa', 'Azul', 'Blanco cálido'],
  placeTitle: 'Arrastra en la vista previa', placeText: 'Mueve la letra adonde quieras o toca un punto de la pantalla. Cada estilo recuerda su posición.',
  rows: ['Arriba', 'En medio', 'Abajo'], columns: ['izquierda', 'centro', 'derecha'], monitor: 'Pantalla', mainMonitor: 'Principal',
  snap: 'Ajustar a los bordes', snapHint: 'Se ajusta cerca de las esquinas y del centro', top: 'Siempre en primer plano', topHint: 'Solo para este estilo',
  through: 'Ignorar el ratón', throughHint: 'Desactívalo para arrastrar la letra en la pantalla',
  onTime: 'La letra va con la voz', early: 'La letra se adelanta', late: 'La letra se retrasa', voice: 'Voz', lyric: 'Letra',
  byWord: 'Palabra por palabra', byWordHint: 'Karaoke y Cinético', byPhrase: 'Línea completa', byPhraseHint: 'Mínimo, Detallado, Contexto y Terminal',
  noShift: 'A tiempo', before: '{n} s antes', after: '{n} s después', reload: 'Volver a buscar la letra',
  language: 'Idioma', boot: 'Iniciar con Windows', bootHint: 'Se queda en la bandeja del sistema, junto al reloj', visible: 'Mostrar la letra en pantalla', visibleHint: 'También puedes hacerlo desde la bandeja del sistema',
  cache: 'Letras guardadas en este equipo', cacheCount: (n) => (n === 1 ? '1 canción disponible sin conexión' : n ? `${n.toLocaleString('es')} canciones disponibles sin conexión` : 'Aún no hay ninguna'),
  cacheConfirm: 'Las letras se descargarán de nuevo cuando suenen las canciones.', erase: 'Borrar letras', eraseAll: 'Borrar todo', keep: 'Conservar',
  saved: 'Todo guardado', live: 'Los cambios se aplican al instante', undo: 'Deshacer', close: 'Cerrar', minimize: 'Minimizar',
  nothing: 'No suena nada', nothingHint: 'Pon una canción para ver la letra aquí', sections: 'Secciones', preview: 'Vista previa del escritorio', adjust: 'Ajustes',
  words: ['la', 'ciudad', 'sueña', 'en', 'azul'],
  update: {
    version: 'Versión', to: (version) => `Actualizar a ${version}`, check: 'Buscar actualizaciones', latest: 'Ya tienes la última versión', checking: 'Buscando',
    downloading: 'Descargando', failed: 'No ha funcionado. Inténtalo de nuevo en un rato', hint: 'Te avisaremos cuando salga una nueva', restarts: 'La aplicación se cierra y se abre sola',
  },
  tray: { settings: 'Configuración', toggle: 'Mostrar u ocultar la letra', quit: 'Salir' },
  fatal: (detail) => `No se pudo iniciar el servicio de letras${detail ? `: ${detail}` : ''}`,
}
