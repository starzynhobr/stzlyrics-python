import type { pt } from './pt'

export const en: typeof pt = {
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
  noShift: 'On time', before: '{n} s early', after: '{n} s late', reload: 'Search the lyrics again',
  language: 'Language', boot: 'Open with Windows', bootHint: 'Stays in the tray, near the clock', visible: 'Show lyrics on screen', visibleHint: 'You can also switch it from the tray',
  cache: 'Lyrics saved on this PC', cacheCount: (n) => (n === 1 ? '1 song, ready offline' : n ? `${n.toLocaleString('en')} songs, ready offline` : 'None yet'),
  cacheConfirm: 'Lyrics will be downloaded again when they play.', erase: 'Delete lyrics', eraseAll: 'Delete all', keep: 'Keep',
  saved: 'All saved', live: 'Changes apply right away', undo: 'Undo', close: 'Close', minimize: 'Minimize',
  nothing: 'Nothing playing', nothingHint: 'Play a song to see its lyrics here', sections: 'Sections', preview: 'Desktop preview', adjust: 'Settings',
  words: ['a', 'city', 'turns', 'to', 'song'],
  update: {
    version: 'Version', to: (version) => `Update to ${version}`, check: 'Check for updates', latest: 'You have the latest version', checking: 'Checking',
    downloading: 'Downloading', failed: 'That did not work. Try again in a while', hint: 'You will be told when a new one is out', restarts: 'The app closes and opens by itself',
  },
  tray: { settings: 'Settings', toggle: 'Show or hide lyrics', quit: 'Quit' },
  fatal: (detail) => `The lyrics service did not open${detail ? `: ${detail}` : ''}`,
}
