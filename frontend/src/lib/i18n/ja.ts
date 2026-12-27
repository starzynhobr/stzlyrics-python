import type { pt } from './pt'

export const ja: typeof pt = {
  status: { idle: '', loading: '', synced: '', unsynced: 'この歌詞には時間情報がありません', missing: 'この曲の歌詞が見つかりません', offline: 'オフラインです。再接続しています' },
  tabs: { style: 'スタイル', colors: '色', place: '位置', rhythm: 'タイミング', app: 'アプリ' },
  modes: {
    minimal: ['シンプル', '今の行だけ'], detailed: ['詳細', '歌詞、アーティスト名、曲名'], context: ['前後の行', '前後2行ずつ'],
    karaoke: ['カラオケ', '歌声に合わせて色が変わります'], kinetic: ['キネティック', '1行ずつポスター風に表示'], terminal: ['ターミナル', '時計付きのパネル'],
  },
  size: 'サイズ', background: '背景', clear: '透明', dark: '暗いステージ', theme: 'テーマ', day: 'ライト', night: 'ダーク',
  colorFrom: 'アクセントカラーの選び方',
  colorSources: {
    cover: ['ジャケット', 'ジャケットに合わせる', '再生中のアルバムに合わせて、歌詞の強調色とこのウィンドウの色が変わります。'],
    desktop: ['デスクトップ', '壁紙に合わせる', '壁紙で最も目立つ色で歌詞を強調します。動く壁紙にも対応しています。'],
    fixed: ['固定色', '自分で色を選ぶ', '曲が変わっても歌詞の強調色は変わりません。'],
  },
  inUse: '使用中', ownColor: '別の色を選ぶ', textColor: '歌詞の色', shadow: '歌詞に影を付ける', shadowHint: '明るい背景でも読みやすくなります',
  accents: ['黄色', 'ピンク', '青', '温かみのある白'],
  placeTitle: 'プレビューでドラッグ', placeText: '歌詞を好きな場所にドラッグするか、画面をタップしてください。位置はスタイルごとに保存されます。',
  rows: ['上', '中央', '下'], columns: ['左', '中央', '右'], monitor: 'ディスプレイ', mainMonitor: 'メイン',
  snap: '端にスナップ', snapHint: '四隅や中央に近づくと吸着します', top: '常に最前面に表示', topHint: 'このスタイルだけに適用されます',
  through: 'マウス操作を無視', throughHint: 'オフにすると画面上で歌詞を直接ドラッグできます',
  onTime: '歌声と歌詞が合っています', early: '歌詞が先に出ます', late: '歌詞が後から出ます', voice: '歌声', lyric: '歌詞',
  byWord: '単語ごと', byWordHint: 'カラオケ、キネティック', byPhrase: '1行ごと', byPhraseHint: 'シンプル、詳細、前後の行、ターミナル',
  noShift: 'ずれなし', before: '{n}秒早く', after: '{n}秒遅く', reload: '歌詞を再検索',
  language: '言語', boot: 'Windows と同時に起動', bootHint: '時計の横の通知領域にアイコンが表示されます', visible: '画面に歌詞を表示', visibleHint: '通知領域からも切り替えられます',
  cache: 'この PC に保存した歌詞', cacheCount: (n) => (n ? `${n.toLocaleString('ja')}曲をオフラインで利用できます` : 'まだありません'),
  cacheConfirm: '次に曲を再生すると、歌詞がもう一度ダウンロードされます。', erase: '歌詞を削除', eraseAll: 'すべて削除', keep: '残す',
  saved: '保存しました', live: '変更はすぐに反映されます', undo: '元に戻す', close: '閉じる', minimize: '最小化',
  nothing: '再生中の曲はありません', nothingHint: '曲を再生するとここに歌詞が表示されます', sections: 'セクション', preview: 'デスクトップのプレビュー', adjust: '設定',
  words: ['街', 'じゅうに', '歌声', 'が', '響く'],
  update: {
    version: 'バージョン', to: (version) => `${version} に更新`, check: '更新を確認', latest: '最新バージョンです', checking: '確認しています',
    downloading: 'ダウンロード中', failed: '更新できませんでした。しばらくしてからもう一度お試しください', hint: '新しいバージョンが出るとお知らせします', restarts: 'アプリは自動的に閉じて、開き直します',
  },
  tray: { settings: '設定', toggle: '歌詞の表示切り替え', quit: '終了' },
  fatal: (detail) => `歌詞サービスを起動できませんでした${detail ? `：${detail}` : ''}`,
}
