import type { pt } from './pt'

export const fr: typeof pt = {
  status: { idle: '', loading: '', synced: '', unsynced: 'Ces paroles ne sont pas synchronisées', missing: 'Pas de paroles pour ce titre', offline: 'Hors connexion. Nouvel essai en cours' },
  tabs: { style: 'Style', colors: 'Couleurs', place: 'Position', rhythm: 'Rythme', app: 'Appli' },
  modes: {
    minimal: ['Minimal', 'Juste la ligne en cours'], detailed: ['Détaillé', 'Ligne, artiste et titre'], context: ['Contexte', 'Deux lignes avant et après'],
    karaoke: ['Karaoké', 'Se colore au fil du chant'], kinetic: ['Cinétique', 'Une affiche par ligne'], terminal: ['Terminal', 'Panneau avec horloge'],
  },
  size: 'Taille', background: 'Fond', clear: 'Transparent', dark: 'Scène sombre', theme: 'Thème', day: 'Clair', night: 'Sombre',
  colorFrom: 'Source de la couleur d’accentuation',
  colorSources: {
    cover: ['Pochette', 'La pochette donne le ton', 'Les paroles en surbrillance et cette fenêtre reprennent la couleur de l’album en cours.'],
    desktop: ['Bureau', 'Ton fond d’écran donne le ton', 'La surbrillance reprend la couleur dominante de ton fond d’écran, même s’il est animé.'],
    fixed: ['Couleur fixe', 'Tu choisis la couleur', 'La couleur de surbrillance reste la même pour tous les morceaux.'],
  },
  inUse: 'Actuelle', ownColor: 'Choisir une autre couleur', textColor: 'Couleur des paroles', shadow: 'Ombre du texte', shadowHint: 'Facilite la lecture sur fond clair',
  accents: ['Jaune', 'Rose', 'Bleu', 'Blanc chaud'],
  placeTitle: 'Déplace les paroles dans l’aperçu', placeText: 'Fais glisser les paroles où tu veux ou touche un point de l’écran. Chaque style garde sa position.',
  rows: ['Haut', 'Milieu', 'Bas'], columns: ['gauche', 'centre', 'droite'], monitor: 'Écran', mainMonitor: 'Principal',
  snap: 'Aligner sur les bords', snapHint: 'S’aligne près des coins et du centre', top: 'Toujours au premier plan', topHint: 'Uniquement pour ce style',
  through: 'Ignorer la souris', throughHint: 'Désactive cette option pour déplacer les paroles directement à l’écran',
  onTime: 'Les paroles suivent la voix', early: 'Les paroles sont en avance', late: 'Les paroles sont en retard', voice: 'Voix', lyric: 'Paroles',
  byWord: 'Mot par mot', byWordHint: 'Karaoké et Cinétique', byPhrase: 'Ligne entière', byPhraseHint: 'Minimal, Détaillé, Contexte et Terminal',
  noShift: 'En rythme', before: '{n} s d’avance', after: '{n} s de retard', reload: 'Rechercher à nouveau les paroles',
  language: 'Langue', boot: 'Lancer au démarrage de Windows', bootHint: 'L’icône reste dans la zone de notification, près de l’horloge', visible: 'Afficher les paroles à l’écran', visibleHint: 'Tu peux aussi le faire depuis la zone de notification',
  cache: 'Paroles enregistrées sur ce PC', cacheCount: (n) => (n === 1 ? '1 morceau disponible hors connexion' : n ? `${n.toLocaleString('fr')} morceaux disponibles hors connexion` : 'Aucune pour le moment'),
  cacheConfirm: 'Les paroles seront téléchargées à la prochaine écoute.', erase: 'Supprimer les paroles', eraseAll: 'Tout supprimer', keep: 'Garder',
  saved: 'Tout est enregistré', live: 'Les changements s’appliquent aussitôt', undo: 'Annuler', close: 'Fermer', minimize: 'Réduire',
  nothing: 'Aucune lecture en cours', nothingHint: 'Lance un morceau pour voir ses paroles ici', sections: 'Sections', preview: 'Aperçu du bureau', adjust: 'Réglages',
  words: ['la', 'ville', 'vit', 'en', 'musique'],
  update: {
    version: 'Version', to: (version) => `Passer à la version ${version}`, check: 'Rechercher une mise à jour', latest: 'Tu as déjà la dernière version', checking: 'Recherche en cours',
    downloading: 'Téléchargement', failed: 'Ça n’a pas marché. Réessaie un peu plus tard', hint: 'Une notification t’attendra à la prochaine sortie', restarts: 'L’appli se ferme et se rouvre toute seule',
  },
  tray: { settings: 'Paramètres', toggle: 'Afficher ou masquer les paroles', quit: 'Quitter' },
  fatal: (detail) => `Impossible de démarrer le service de paroles${detail ? ` : ${detail}` : ''}`,
}
