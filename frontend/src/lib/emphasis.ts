/**
 * Which word of a line carries the colour. No understanding of the text: word lists say which
 * words are filler and which are charged, and the whole song says which ones it is about.
 */
const LANGUAGES = ['en', 'pt', 'es', 'it', 'fr', 'de', 'ja'] as const
type Lang = (typeof LANGUAGES)[number]

/** Words that hold a sentence together, and verbs and adverbs too common to mean much alone. */
const WEAK: Record<Lang, string> = {
  en: `alright mean means next supposed today tonight tomorrow yesterday a about above after again ain't all almost along already also although always am an and another any anybody anymore anyone anything
    anyway are around as at away back be became because been before behind being below best better between both but by came can cannot
    cause come comes coming could did do does doing done down each either else enough even ever every everybody everyone everything
    few for from gave get gets getting give go goes going gone gonna got gotta had has have having he her here hers herself him himself
    his how if in inside instead into is it its itself just keep kept knew know knows let lets like little long look looking lot made
    make makes making many may maybe me mean might mine more most much must my myself near need never next no nobody none nor not nothing
    now of off oh on once one only onto or other our ours ourselves out outside over own part people perhaps please put quite rather
    ready really right said same saw say saying says see seen seem seems she should show since so some somebody someone something
    sometimes somewhere soon still stuff such sure take taken takes tell than that the their theirs them themselves then there these
    they thing things think this those though thought through till to together told too took toward towards tried true try trying turn
    two under until up upon us use used very wanna want wanted wants was way we well went were what whatever when whenever where
    wherever whether which while who whoever whole whom whose why will wish with within without won would yeah yes yet you your yours
    yourself around`,
  pt: `amanhã ontem a agora ainda além algo alguém algum alguma algumas alguns ali antes ao aos apenas aquela aquelas aquele aqueles aquilo aqui as assim
    até através bem cada cadê coisa coisas com como contra cê da daquela daquele das de dela delas dele deles demais dentro depois desde dessa
    desse desta deste deu dever dia disse disso dizer diz do dos e ela elas ele eles em embora enquanto então entre era eram essa essas
    esse esses esta estamos estar estas estava este estes estou está estão eu fazer faz fez ficar fica foi fora foram fosse gente há hoje
    ir isso isto já la lhe lo lugar lá mais mas me meio melhor mesma mesmo meu meus minha minhas muita muitas muito muitos na nada nas
    nela nele nem nessa nesse nesta neste ninguém no nos nossa nossas nosso nossos nunca não né nós o onde os ou outra outras outro outros
    para parece pela pelas pelo pelos perto pois por porque porquê pouco pode poder pra pras pro pros quais qual qualquer quando quanto
    quase que quem quer querer quero quis se seja sem sempre ser seu seus sido sim sob sobre somos sou sua suas são só também tanta tanto
    te tem temos tenho ter teu teus teve tipo toda todas todo todos traz tua tuas tudo tá tão têm tô um uma umas uns vai vamos vem ver
    vez vezes você vocês vou vão às à é`,
  es: `ayer mañana a acá ahora al algo alguien algún alguna algunos allá allí antes aquel aquella aquí así aunque bien cada casi como con contra cosa cosas
    cual cuando cuanto cómo da dar de decir del desde después dice dijo donde dos dónde e el ella ellas ellos en entonces entre era eran
    eres es esa ese eso esos esta estaba estamos estar estas este esto estos estoy está están fue fuera ha haber hace hacer hacia han
    hasta hay he hoy ir la las le les lo los luego más mas me mejor mi mis mientras mismo mucha mucho muchos muy mí nada nadie ni ninguna
    ninguno no nos nosotros nuestra nuestro nunca o os otra otras otro otros para parece pero poco poder por porque pronto puede puedo
    pues que quien quiere quiero quién qué se sea ser si siempre sin sobre solo somos son soy su sus sé sí sólo también tan tanto te
    tener tengo ti tiene tienes todavía toda todas todo todos tu tus tuya tuyo tú un una unas uno unos usted va vamos van veces ver vez
    voy vos y ya yo él`,
  it: `domani ieri stasera a abbiamo adesso ai al alla alle allora alcuni altra altri altro anche ancora appena avere aveva bene c'è che chi ci ciò come con
    contro cos'è cosa cose così cui da dai dal dalla dalle davvero degli dei del dell della delle dentro deve di dice dire dopo dove due
    e ed era eri essere fa fare fino fatto forse fra fuori già gli ha hai hanno ho i il in io la le lei li lo loro lui ma mai me meglio
    meno mentre mi mia mie miei mio molto ne nei nel nella nelle nessuno niente no noi non nostra nostro nulla o ogni oggi oltre ora per
    perché perciò però più po poi posso prima proprio può qualche qualcosa quale quando quanto quasi quella quelle quelli quello questa
    queste questi questo qui quindi sarà se sei sempre senza si sia siamo siete solo sono sopra sotto sta stai stare stato sto su sua
    sue sugli sul sulla suo suoi tanto te ti tra troppo tu tua tue tuo tuoi tutta tutte tutti tutto un una uno va vai vado verso vi via
    voglio voi volta vuoi è`,
  fr: `à maintenant demain hier aujourd'hui a ai aie ainsi alors après as assez au aucun aucune aussi autre autres aux avais avait avant avec avez avoir avons bien c'est ça car
    ce cela celle celui ces cet cette ceux chaque chez chose choses comme comment d dans de depuis des dire dis dit donc dont du déjà
    elle elles en encore entre es est et étais était êtes être eu eux faire fais fait faut fois font hors ici il ils j jamais je jusqu
    jusque l la laisse le les leur leurs lui là ma mais me mes mieux moi moins mon même n ne ni nos notre nous on ont ou où par parce
    pas pendant peu peut peux plus plutôt pour pourquoi pourtant près puis qu quand que quel quelle quelque quelques qui quoi rien s sa
    sais sait sans se sera ses seulement si soi soit sommes son sont sous suis sur t ta tant te tes toi ton toujours tous tout toute
    toutes trop très tu un une va vais vas vers veut veux voilà voir vont vos votre vous vraiment y`,
  de: `heute gestern morgen ab aber alle allem allen alles als also am an andere anderen auch auf aus bald bei beim bin bis bist da dabei damit dann daran darauf
    das dass dein deine deinem deinen deiner dem den denn der des dich die dies diese diesem diesen dieser dieses dir doch dort du durch
    ein eine einem einen einer eines einfach einmal er es etwas euch euer für ganz gar geht genau gerade gibt gut hab habe haben hast hat
    hatte hier hin hinter ich ihm ihn ihnen ihr ihre ihren im immer in ins irgendwann irgendwo ist ja jede jeden jeder jedes jemand jetzt
    kann kannst kein keine keinen komm kommt können lass lassen mach machen macht mal man mehr mein meine meinem meinen meiner mich mir
    mit muss musst nach neben nicht nichts nie niemals niemand nimmer noch nun nur ob oder ohne raus schon sehr sein seine seinem seinen
    seit selbst sich sie sind so sollen soll sondern sonst über um und uns unser unsere unter viel vielleicht vom von vor war waren warum
    was weg weil weiß welche wenn wer werden wie wieder will willst wir wird wirst wo wohin wollen wurde während würde zu zum zur zwischen`,
  ja: '',
}

/** Charged words: feeling, body, elements, violence, faith, light and dark. A star stands for any ending. */
const STRONG: Record<Lang, string> = {
  en: `abyss ache* battle* bitter* buried bury invincible wicked afraid agony alive alone angel* anger angry apart ash ashes beast beaut* bleed* blind* blood* bone* born break* breath* bright
    broke* bullet* burn* cage* chain* chaos cold* courage crash* crawl* crazy cried cries cross cruel crush* cry crying curse* damage* damn*
    danger* dark* dead* death* demon* desire* despair destroy* devil* die died dies dream* drown* dust dying edge empt* enem* escape*
    eternal* evil face faith* fade* fading fake fall* fallen fate fear* fell fever* fight* fire* flame* flesh fly flying forever forgive*
    forgotten fought free* frozen fury ghost* glory god gods goodbye grave* grief guilt* gun* hate* hated haunt* heal* heart* heaven* hell
    hero* hold hollow holy home honest* hope* hunger hungry hurt* ice innocen* insane kill* king* kiss* knife* lie lies lifeless light*
    lonely lord lose losing loss lost love* loves lovely lover* loving lunatic mad madness mercy mirror* miracle* misery monster* moon mourn*
    murder* naked night* nightmare* numb pain* paradise peace piece* poison* power* pray* prison* promise* proud queen rage* rain* regret*
    revenge rise rising rivers rot rotten ruin* run running sacrifice* sad sadness sacred savage* save* savior scar* scared scars scream*
    secret* shadow* shame* shatter* shine* shining sick* silence* silent sin sinner* sins skin sky skies slave* smoke* soul* sorrow* star
    stars stolen storm* strong* suffer* suffocat* suicide sun survive* sweat sword* tear tears tears terror throne thunder* torn torture* tragedy
    trust* truth* ugly undone venom victor* violen* void war wars waste* wasted weak* weapon* whisper* wicked wild* wings wolf wolves wound*`,
  pt: `abismo* abraço* adeus alma* amad* amar amei amo amor* anjo* arma* asas beij* beleza bonit* brilh* brig* cair caindo calor caos cansad*
    chama* chamas chão chor* chuva* cicatriz* coração corações corpo* correntes coragem cruel cruz cruzes culpa* céu* demônio* derret* desejo*
    desespero destino* destru* deus deuses diabo dor dores escur* escuridão esperança* espelho* espírito* estrela* etern* fé feli* ferid*
    fera* fogo* fome força* frio* fuga fugir fumaça fúria gelo grit* guerra* herói* honra ilus* inferno* inimig* insano inveja lágrima* lembrança*
    liberdade livre* lobo* louc* lua luta* lutar luto luz* luzes maldi* mat* máscara* medo* mentir* milagre* monstro* morr* mort* mundo noite*
    olhar olhos ódio paixão paz pecad* perdão perd* perig* pesadelo* poder* prisão quebr* queim* raiva rei rainha ruína* sangr* sangue
    saudade* segredo* silêncio sofr* sol solidão sombra* sonh* sorriso* sozinh* tempestade* tristeza triste* trevas vazi* veneno* verdade*
    vingança viver vivo voar voz`,
  es: `abismo* abrazo* adiós alma* amar amo amor* ángel* arde* arma* alas bes* brilla* cadenas caer caos ceniza* cicatri* cielo* corazón corazones
    coraje cruel cuerpo* culpa* demonio* deseo* destino* diablo dios dolor* esperanza* espejo* estrella* etern* fe feliz frío fuego* fuerza*
    furia grit* guerra* herida* hielo infierno* libertad libre* llam* llor* lluvia* lobo* loc* luna luz luces lágrima* mat* mentira* miedo*
    milagro* monstruo* morir muert* mundo muerte noche* odi* ojos oscur* paz pasión pecad* pelea* perd* pesadilla* quem* rabia rey reina
    romp* roto rota sangr* sangre secreto* silencio sol soledad sombra* soñ* sonrisa* sueñ* sufr* tormenta* triste* vací* veneno verdad*
    venganza vivir vivo volar voz`,
  it: `abisso addio ali amar* amo amor* angel* anima* arma armi bacio baci bell* brucia* buio cade* caos catene cenere cicatric* cielo coraggio corpo*
    croce crudele cuor* demon* desideri* destino diavolo dio dolor* eroe* etern* fede felic* ferit* forza freddo fuoco furia fuga ghiaccio grid*
    guerra* inferno lacrim* libertà liber* luce luci luna lupo lupi magia matt* mente* bugi* miracol* mondo morir* mort* mostr* nemic* notte notti
    occhi odio ombr* oscur* pace pace passione paur* peccat* perd* pioggia piang* rabbia re regina sangue segret* silenzio sogn* sol* sole
    solitudine sorriso* sofferenza speranza specchio stelle stella tempesta trist* uccid* urla* vendetta veleno verità vita viv* volare vuoto`,
  fr: `abîme adieu âme* ailes amour* ange* arme* aime* baiser* beau* beauté blessure* brille* brûl* cassé* cauchemar* cendre* chaîne* chaos chagrin ciel
    cicatrice* cœur* coeur* colère corps courage cri cris crier croix cruel* danse* démon* désir* désespoir destin diable dieu* douleur* enfer
    ennemi* espoir* étoile* éternel* fantôme* feu* flamme* folie foi force* fou folle froid* fureur fumée glace guerre* haine héros heureu*
    larme* liberté libre* lumière* lune loup* mensonge* mentir merveille* miracle* miroir* monde monstre* mort* mour* noir* nuit* ombre* orage*
    paix paradis passion peau péché* perdre perdu* peur* pleur* pluie poison pouvoir prison promesse* rage reine roi* rêve* ruine* sang seul*
    secret* silence* soleil solitude souffr* sourire* tempête* triste* tuer vengeance vérité* vide* vie vivre voix vole*`,
  de: `abgrund abschied allein angst ängste asche atem* augen blind blut* böse brenn* brich* bruch chaos dämon* dunkel* eis einsam* engel* erinnerung*
    ewig* falle* fallen feind* feuer* flamme* flieg* flügel flucht frei* freiheit fremd furcht gebrochen gefahr gefangen* geheimnis* geist*
    gewalt gift glaube* glück* gott götter grab hass* heilig* held* herz* himmel hoffnung* hölle* hunger kalt* kälte kampf* kämpf* ketten könig*
    körper kraft krieg* kuss küss* leben* leer* leid* licht* lieb* lüge* macht mond monster mut nacht* nächte narbe* paradies qual* rache regen
    ruhe schatten schein* schmerz* schrei* schuld* schwach* schwarz* seele* sehnsucht sonne* stark* stern* sterb* still* stille stimme* sturm*
    sünde* tanz* teufel tod* tot* töt* traum* träum* tränen traurig* treu* verlor* verloren verrat wahnsinn wahrheit* wein* welt wild* wind
    wolf wunde* wunder* wut zerbr* zerstör* zorn`,
  ja: '愛 恋 夢 涙 心 命 死 血 闇 光 炎 火 星 空 月 夜 風 雨 雪 海 花 桜 声 歌 傷 痛 嘘 罪 罰 神 鬼 魂 孤 独 永 遠 世 界 君 僕 笑 泣 叫 戦 壊 消 燃 輝 祈 願 希 望 絶 怒 憎 影 翼 運 奇 跡',
}

interface Lexicon { weak: Set<string>; strong: Set<string>; stems: string[] }
const split = (text: string) => text.split(/\s+/).filter(Boolean)
const LEXICONS = Object.fromEntries(LANGUAGES.map((lang) => {
  const strong = split(STRONG[lang])
  return [lang, { weak: new Set(split(WEAK[lang])), strong: new Set(strong.filter((word) => !word.endsWith('*'))), stems: strong.filter((word) => word.endsWith('*')).map((word) => word.slice(0, -1)) }]
})) as Record<Lang, Lexicon>

const isAsian = (word: string) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word)
const letters = (word: string) => (word.match(/[\p{L}\p{N}]/gu) ?? []).length

/** Lower case, without the punctuation around it; "runnin'" counts as "running". */
export const bareWord = (word: string) =>
  word.toLowerCase().replace(/[’‘´`]/g, "'").replace(/(..)in'(?=\P{L}*$)/u, '$1ing').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')

/** The part of a contraction that means something: "l'amour" is "amour", "heart's" is "heart". */
function root(word: string, lang: Lang): string {
  if (lang === 'fr' || lang === 'it') return word.replace(/^\p{L}{1,6}'(?=\p{L}{2})/u, '')
  return lang === 'en' ? word.replace(/'s$/, '') : word
}

const isWeak = (word: string, lang: Lang) => {
  if (isAsian(word)) return !/[\p{Script=Han}\p{Script=Katakana}]/u.test(word)
  if (lang === 'en' && /(n't|'(ll|re|ve|d|m))$/.test(word)) return true
  const { weak } = LEXICONS[lang]
  return weak.has(word) || weak.has(root(word, lang)) || letters(root(word, lang)) < 2
}

const isStrong = (word: string, lang: Lang) => {
  if (isAsian(word)) return [...word].some((char) => LEXICONS.ja.strong.has(char))
  const { strong, stems } = LEXICONS[lang]
  const bare = root(word, lang)
  return strong.has(bare) || stems.some((stem) => bare.startsWith(stem))
}

/** What the whole song says about its words. */
export interface Theme {
  /** One language, or two when the song really mixes them: "war" is a verb in German. */
  languages: Lang[]
  bonus: Map<string, number>
}

function languagesOf(words: string[]): Lang[] {
  const hits = LANGUAGES.map((lang) => ({ lang, count: words.filter((word) => LEXICONS[lang].weak.has(word)).length })).sort((a, b) => b.count - a.count)
  const [first, ...rest] = hits
  if (!first.count) return ['en']
  // Close relatives share many small words, so only English counts as a second language, by the words that are its own.
  const own = words.filter((word) => LEXICONS.en.weak.has(word) && !LEXICONS[first.lang].weak.has(word)).length
  return first.lang !== 'en' && rest.length && own >= first.count * 0.3 ? [first.lang, 'en'] : [first.lang]
}

/** Read the song once: its languages, the words of its title, those of its chorus and those it wears out. */
export function themeOf(lines: string[][], title = ''): Theme {
  const texts = lines.map((words) => words.map(bareWord).filter(Boolean))
  const times = new Map<string, number>()
  for (const words of texts) if (words.length) times.set(words.join(' '), (times.get(words.join(' ')) ?? 0) + 1)
  const inLines = new Map<string, number>()
  const inChorus = new Set<string>()
  for (const [text, count] of times) for (const word of new Set(text.split(' '))) {
    inLines.set(word, (inLines.get(word) ?? 0) + 1)
    if (count > 1) inChorus.add(word)
  }
  const bonus = new Map<string, number>()
  const named = new Set(split(title).map(bareWord))
  for (const [word, count] of inLines) {
    let value = 0
    if (named.has(word)) value += 3
    // Sung again and again, but only in a line or two: the mark of a chorus.
    if (inChorus.has(word) && count <= 2) value += 2
    if (!named.has(word) && count >= 4 && count > times.size * 0.15) value -= 3
    if (value) bonus.set(word, value)
  }
  return { languages: languagesOf(texts.flat()), bonus }
}

/** Index of the word to highlight: meaning first, then its part in the song, then length; the later one wins a tie. */
export function emphasis(words: string[], theme: Theme = themeOf([words])): number {
  let best = 0
  let score = -Infinity
  words.forEach((word, index) => {
    const bare = bareWord(word)
    const size = letters(bare)
    let value = Math.min(size, 10) * 0.35
    if (size && !theme.languages.some((lang) => isWeak(bare, lang))) {
      value += 10 + (theme.bonus.get(bare) ?? 0)
      if (theme.languages.some((lang) => isStrong(bare, lang))) value += 4
    }
    if (value >= score) [best, score] = [index, value]
  })
  return best
}
