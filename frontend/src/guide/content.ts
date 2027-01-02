/**
 * 遊び方ガイドの内容。アプリ内ダイアログ・Markdown・撮影はすべてこの定義を使う。
 * 画面の文言を変えたら、ここも合わせて直す。
 */
import type { PlayMode } from '../domain/settings/playMode'
import type { Guide, GuideAnnotationAdjust, GuideHighlight, GuideTarget } from './types'

const button = (name: string): GuideTarget => ({ role: 'button', name, exact: true })
const region = (name: string): GuideTarget => ({ role: 'region', name, exact: true })
const css = (selector: string): GuideTarget => ({ css: selector })
/** 遊び方を選ぶ画面のボタン */
const mode = (name: PlayMode | 'tsume'): GuideTarget => css(`.mode-picker [data-mode="${name}"]`)
const group = (name: string): GuideTarget => ({ role: 'group', name, exact: true })

/** 指定順に 1 から番号を振る */
/** 注釈を作る。3 つ目に手動調整（adjust）を書ける。自動の配置で直しきれないときだけ使う */
const marks = (...items: [GuideTarget, string, GuideAnnotationAdjust?][]): GuideHighlight[] =>
  items.map(([target, caption, adjust], index) => ({
    target,
    label: index + 1,
    caption,
    ...(adjust ? { adjust } : {})
  }))

export const GUIDE: Guide = {
  title: 'シンプル将棋の遊び方',
  intro:
    'シンプル将棋は、1 台の画面で 2 人が交代しながら指すことも、CPU（コンピューター）と指すこともできる将棋アプリです。このガイドでは、対局の始め方から結果の確認までを順に説明します。',
  // 2026-12-13 の試聴で決定（docs/guide-video/05-phase0-findings.md の「話者の試聴」）
  voice: {
    engine: 'voicevox',
    styleId: 14,
    speakerName: '冥鳴ひまり',
    styleName: 'ノーマル',
    speedScale: 1.0,
    intonationScale: 1.3,
    pitchScale: 0,
    volumeScale: 1.0,
    sfxVolume: 0.35
  },
  sections: [
    {
      id: 'start',
      title: '対局を始める',
      video: {
        id: 'start-and-move',
        title: '対局の始め方と駒の動かし方',
        scenario: 'start',
        poster: 'start-dialog',
        chapters: [
          {
            title: '対局を始める',
            steps: [
              {
                action: { type: 'click', target: mode('human') },
                narration: 'はじめに、遊び方を選びます。1 台を 2 人で使うときは「対人戦」です。'
              },
              {
                action: { type: 'click', target: css('[role="dialog"] [data-kind="primary"]') },
                narration: '「対局を始める」を押すと、時計が動き出して対局が始まります。'
              }
            ]
          },
          {
            title: '駒を動かす',
            steps: [
              {
                action: { type: 'click', target: css('[aria-label^="７七 "]') },
                narration: '先手から指します。動かしたい駒を押すと、動かせるマスに点が付きます。',
                telop: { text: '歩は 1 マス前に進めます', steps: 2 },
                // 駒を選んで動かすまで、7七に寄る（7六も画面に入る）
                camera: { target: css('[aria-label^="７七 "]') }
              },
              {
                action: { type: 'click', target: css('[aria-label="７六"]') },
                narration: '点の付いたマスを押すと駒が動き、後手の番になります。'
              },
              {
                action: { type: 'click', target: css('[aria-label^="３三 "]') },
                narration: '後手も同じように、動かしたい駒を押します。',
                camera: 'reset'
              },
              {
                action: { type: 'click', target: css('[aria-label="３四"]') },
                narration: '指した手は、右側の棋譜に記録されます。'
              }
            ]
          }
        ]
      },
      steps: [
        {
          title: '遊び方を選んで始める',
          body: [
            'アプリを開くと「遊び方を選ぶ」と表示されます。「ストーリー」は CPU の人物に順番に勝ち進み、「対 CPU 戦」は勝った相手と何度でも対局します。「対人戦」は 1 台を 2 人で使います。「観戦」は CPU どうしの対局を見て、「詰将棋」は問題を解きます。',
            '「対 CPU 戦」と「観戦」は、ストーリーで 1 人に勝つと使えるようになります。',
            '遊び方を選ぶと、設定の画面が出ます。「対局を始める」を押すと時計が動き出します。Enter キーでも始められます。最初は持ち時間なしで、使った時間を記録します。'
          ],
          shot: {
            id: 'start-dialog',
            scenario: 'start',
            alt: '遊び方を選ぶ画面。ストーリー・対 CPU 戦・対人戦・観戦・詰将棋の 5 つのボタンがある',
            highlights: marks(
              [mode('story'), '次の相手に挑む'],
              [mode('cpu'), '勝った相手と対局する'],
              [mode('human'), '2 人で指す']
            )
          }
        },
        {
          title: '遊び方を変える',
          body: [
            '画面上部のいまの遊び方の名前（「対人戦」など）を押すと、いつでも選び直せます。対局中は、新しい対局を始めるときに、いまの対局を終えてよいかを確かめます。終えた対局は、履歴に残りません。',
            '「閉じる」や Esc キーで閉じた後は、画面上部の「対局を始める」からも選べます。'
          ],
          shot: {
            id: 'start-header',
            scenario: 'start',
            actions: [{ type: 'click', target: button('閉じる') }],
            alt: '対局前の画面。遊び方の名前のボタンと、ヘッダーに「対局を始める」ボタンがある',
            highlights: marks(
              [css('.app-header__mode'), 'いまの遊び方。押すと選び直せる'],
              [css('.app-header__actions [data-kind="primary"]'), 'ここからも選べる'],
              [css('.turn-indicator'), 'いまの状態（対局前です）']
            )
          }
        },
        {
          title: '対局の設定を決める',
          body: [
            '「対人戦」では、「対局者」で先手・後手の名前と手合割（駒落ち）を、「持ち時間」で持ち時間・秒読み・考慮時間・計り方を選べます。名前を空けておくと「先手」「後手」と表示します。選んだ設定は保存され、次の対局でも使われます。',
            '持ち時間を選ぶと、使い切ったら負けです（切れ負け）。秒読みも選ぶと、持ち時間を使い切ったあとは 1 手ごとに決まった秒数以内に指します。',
            '「考慮時間」は、秒読みを過ぎたときに自動で使われる 1 分の延長です。決めた回数を使い切るまでは、秒読みを過ぎても負けません。1 分の途中で指しても、その 1 回は使ったことになります。',
            '「計り方」の「チェスクロック」は、使った時間をすべて持ち時間から引きます。「ストップウォッチ」は、1 手ごとに 1 分未満を切り捨てるので、59 秒以内に指せば持ち時間は減りません。'
          ],
          shot: {
            id: 'start-settings',
            scenario: 'start-settings',
            actions: [{ type: 'click', target: mode('human') }],
            alt: '対人戦の設定の画面。「対局者」に先手・後手の名前と手合割、「持ち時間」に持ち時間・秒読み・考慮時間・計り方の欄があり、ボタンの上に選んだ時間のルールが出ている',
            highlights: marks(
              [group('対局者'), '先手・後手の名前と、手合割'],
              [group('持ち時間'), '持ち時間・秒読み・考慮時間・計り方'],
              [css('.game-start-time-rule'), '選んだ時間のルール']
            )
          }
        },
        {
          title: '駒落ち（ハンデ）で指す',
          body: [
            '「手合割」で、強いほうの駒を減らして始められます。香落ちから十枚落ちまでの 9 種類です。駒を減らす側を「上手（うわて）」、もう一方を「下手（したて）」と呼び、上手が先に指します。減らした駒は持ち駒になりません。',
            'CPU との対局では、「駒を落とす側」で CPU か自分かを選びます。CPU との駒落ちは「対 CPU 戦」で選べます（「CPU と対局する」を見てください）。'
          ],
          shot: {
            id: 'handicap',
            scenario: 'handicap',
            alt: '二枚落ちの対局の始め。奥側の上手に飛車と角がなく、「上手の番です」と表示されている',
            highlights: marks(
              [css('.player-band--gote .player-plate'), '駒を減らした上手'],
              [css('.turn-indicator'), '上手から指す']
            )
          }
        },
        {
          title: '持ち時間を見る',
          body: [
            '盤の上下の帯に、対局者の名前・時計・持ち駒をまとめて表示します。時計の大きな数字には意味を添えます。持ち時間がない対局では「消費時間」（使った時間の合計。考えている間も進みます）、持ち時間がある対局では「残り時間」、秒読みに入ると「秒読み残り」、考慮時間を使っている間は「考慮時間」です。考慮時間の残りの回数も横に出ます。指す番で残りが 10 秒以下になると、数字が赤くなり「残り10秒以下」と表示します。',
            '時間を使い切ると、その側の負けで終局します（次の「時間切れで終局する」）。'
          ],
          shot: {
            id: 'time-control',
            scenario: 'timed',
            alt: '持ち時間のある対局。対局者の欄に名前と残り時間、秒読みの秒数が表示されている',
            highlights: marks(
              [css('.player-band--sente .player-plate'), '名前と残り時間（秒読み 30 秒）'],
              [css('.player-band--gote .player-plate'), '相手の残り時間']
            )
          }
        },
        {
          title: '時間切れで終局する',
          body: [
            '持ち時間（秒読みと考慮時間があれば、それも）を使い切ると、その側の負けで終局し、「〇〇の持ち時間が切れました。」と表示されます。対局履歴の理由と統計では「時間切れ」になります。'
          ],
          shot: {
            id: 'timeout-result',
            scenario: 'timeout',
            alt: '「後手（佐藤）の勝ち」のダイアログ。先手（山田）の持ち時間が切れたと表示されている',
            highlights: marks(
              [css('.dialog__title'), '勝った側'],
              [css('.dialog__message'), '時間切れの理由']
            )
          }
        },
        {
          title: '音を切り替える',
          body: [
            '駒を指すと駒音が、王手をかけると王手の音が鳴ります。画面上部の「音 あり」を押すと「音 なし」になり、音を消せます。切り替えは保存されます。'
          ],
          shot: {
            id: 'sound-toggle',
            scenario: 'playing',
            alt: 'ヘッダーの右側に「音 あり」のボタンがある',
            highlights: marks([button('音'), '音のあり・なしを切り替える'])
          }
        },
        {
          title: '案内役に説明してもらう',
          body: [
            'アプリの「遊び方」では、左下の案内役が、図の番号を順に文で説明します。声は出ません。図が見える所で止まると話し始めます。案内役を押すと黙り、もう一度押すと話します。',
            '「止める」を押すと話の途中で止まり、「続ける」で続きから話します。「前へ」は 1 つ前の番号に戻り、「次へ」は残りを飛ばして次の番号へ進みます。',
            '図の説明が終わると、「次へ」のボタンが広がり、吹き出しの右上に次の図の題名が出ます。「次へ」か吹き出しを押すと、次の図の説明が始まります。',
            '絵の左下の回転の印を押すと、イトハと宮内 京子が交代します。右上の電源の印を押すと案内役が休み、もう一度押すと戻ります。'
          ],
          shot: {
            id: 'helper-controls',
            scenario: 'start',
            actions: [
              { type: 'click', target: button('閉じる') },
              { type: 'click', target: button('遊び方') },
              { type: 'click', target: button('① 次の相手に挑む') }
            ],
            alt: '「遊び方」の画面。左下の案内役の吹き出しの右に、「前へ」「止める」「次へ」の印がある',
            highlights: marks(
              [css('.speech-controls'), '説明を操作する'],
              [
                button('案内役の設定'),
                '文字の速さを変える',
                { badge: 'bottom-right', pad: { top: 0 } }
              ],
              [
                button('案内役を休ませる'),
                '説明を休ませる',
                { badge: 'top-right', pad: { top: 0 } }
              ]
            )
          }
        },
        {
          title: '案内役の文字の速さを変える',
          body: [
            '案内役の絵の右下にある歯車の印を押すと、「案内役の設定」が開きます。「文字の速さ」を「ゆっくり」「ふつう」「はやい」「一度に出す」から選べます。選ぶとすぐに変わり、下の見本の文で速さを確かめられます。',
            '「一度に出す」では、文がすぐに全部出ます。次の番号へは、「次へ」を押したときだけ進みます。選んだ速さは保存され、どちらの案内役でも使われます。'
          ],
          shot: {
            id: 'helper-speed',
            scenario: 'start',
            actions: [
              { type: 'click', target: button('閉じる') },
              { type: 'click', target: button('遊び方') },
              { type: 'click', target: button('案内役の設定') }
            ],
            alt: '「案内役の設定」の画面。文字の速さを 4 つの中から選べる',
            highlights: marks([group('文字の速さ'), '速さを選ぶ'])
          }
        }
      ]
    },
    {
      id: 'phone',
      title: 'スマートフォンで広く使う',
      steps: [
        {
          title: 'ホーム画面に追加する',
          body: [
            'ホーム画面に追加すると、アドレスバーのない広い画面で開けます。iPhone では、Safari の共有ボタンから「ホーム画面に追加」を選びます。Android では、Chrome のメニューから「ホーム画面に追加」を選びます。アプリを開いているアドレスが「https」で始まらないときは、Android ではアドレスバーが残ることがあります。',
            'ホーム画面から開くと、勝ち進みや設定がブラウザとは別になり、最初からになることがあります。'
          ]
        },
        {
          title: '全画面にする',
          body: [
            '画面上部の「メニュー」に「全画面 なし」があるときは、押すと全画面になり、アドレスバーが消えます。もう一度押すと戻ります。iPhone では、この項目は出ません。'
          ]
        }
      ]
    },
    {
      id: 'cpu',
      title: 'CPU と対局する',
      steps: [
        {
          title: '相手の人物を選ぶ',
          body: [
            '「遊び方を選ぶ」で「ストーリー」を選びます。',
            'ストーリーでは、弱い相手から順番に対戦します。人物にはそれぞれレベルがあり、数字が大きいほど強くなります。得意の戦法や好きな手も、人によって違います。人物とは、いつもその人のレベル・平手で対局します。「あなたの手番」は、先手・後手・振り駒から選びます。選んだ設定は保存され、次の対局でも使われます。',
            '人物の紹介は、アプリの「遊び方」の目次で「人物」を選ぶと読めます。仕事や好きなもの、ほかの人とのつながりが分かります。まだ開いていない相手は「？？？」と出て、対局できるようになると読めます。',
            '対 CPU 戦で持ち時間を決めた対局では、CPU も残り時間に合わせて指します。レベル 9・10 は、時間に余裕があると、難しい局面で長く考えます（1 手 10 秒まで）。CPU が時間切れになったら、あなたの勝ちです。'
          ],
          shot: {
            id: 'cpu-settings',
            scenario: 'cpu-settings',
            actions: [{ type: 'click', target: mode('story') }],
            alt: 'ストーリーの設定の画面。相手の人物・あなたの手番を選ぶ欄がある',
            highlights: marks(
              [css('.game-start-cpu-profile'), '相手の人物'],
              [css('.game-start-settings__cpu'), 'あなたの手番と名前']
            )
          }
        },
        {
          title: 'ストーリーを選ぶ',
          body: [
            'ストーリーは、CPU の人物の組です。「こもれび町」と「澄浜女子高校の文化祭」があり、どちらも 37 人とレベル 1 から順番に対戦します。',
            '「ストーリーを変える」を押し、一覧から選びます。カードには 1 人目と、最近開いた相手の顔が出て、まだ開いていない所は「？」です。相手は全員入れ替わりますが、どこまで勝ち進んだかはストーリーごとに残るので、いつでも戻って続きから遊べます。',
            '「澄浜女子高校の文化祭」の人物は架空で、写真は画像生成で作ったものです。'
          ],
          shot: {
            id: 'cpu-story',
            scenario: 'cpu-settings',
            actions: [
              { type: 'click', target: mode('story') },
              { type: 'click', target: { role: 'button', name: 'ストーリーを変える' } }
            ],
            alt: 'ストーリーを選ぶダイアログ。こもれび町と澄浜女子高校の文化祭のカードに、相手の顔（開いていない所は「？」）・説明・勝った人数が出ている',
            highlights: marks(
              [css('.story-picker__list > li:nth-child(1)'), 'いま選んでいるストーリー'],
              [css('.story-picker__list > li:nth-child(2)'), '押すと、このストーリーに替わる']
            )
          }
        },
        {
          title: '勝って次の相手を開く',
          body: [
            '「相手を変える」を押すと、人物の一覧が出ます。はじめに対局できるのは 1 人目だけです。「次の相手」に勝つと、その次の 1 人が開きます。平手で、時間制限はありません。先手・後手のどちらで勝っても開きます。負けても、開いた相手は閉じません。',
            '全員に勝つと、「早指し」と「駒落ち」の縛りを選べるようになります。早指しは 1 手 30 秒以内で、1 分の考慮時間を 3 回まで使えます。駒落ちは、あなたが駒を落として指します。落とす駒は、相手のレベルで決まります。縛りで勝つと、その人物にバッジが着きます。',
            '早指しと駒落ちのバッジが両方着いた人物には、「達人」に挑めます。駒落ちと同じ駒を落とし、1 手 30 秒以内で指します。考慮時間はありません。',
            '「勝ち」の付いた相手とは、何度でも対局できます。「おまかせ」なら、開いた相手の中から、対局のたびに 1 人が来ます。',
            '勝ったあとの画面で「（名前）と対局する」を押すと、開いた相手とすぐに対局できます。対局の記録を消しても、開いた相手はそのままです。',
            '負けたあとの画面で「もう一度対局する」を押すと、同じ相手・同じ条件で、すぐに対局できます。対 CPU 戦でも同じです。',
            '1 人目からやり直したいときは、人物の一覧の下にある「進行をリセット」を押します。確認のあと、勝った記録が消えます。元に戻せません。対局履歴と達成は、そのまま残ります。'
          ],
          shot: {
            id: 'cpu-open',
            scenario: 'cpu-settings',
            actions: [
              { type: 'click', target: mode('story') },
              { type: 'click', target: { role: 'button', name: '相手を変える' } }
            ],
            alt: '相手を選ぶダイアログ。勝った 9 人に「勝ち」、ギンタに「次の相手」の印があり、残りは錠の印で伏せてある',
            highlights: marks(
              [css('.character-picker__list > li:nth-child(1)'), 'おまかせ（開いた相手から）'],
              [css('.character-picker__list > li:nth-child(2)'), '勝った相手'],
              [css('.character-picker__list > li:has(.character-card__mark--next)'), '次の相手'],
              [
                css('.character-picker__list > li:has(.character-card__mark--next) + li'),
                'まだ開いていない相手'
              ]
            )
          }
        },
        {
          title: '勝った相手と対局する',
          body: [
            '「対 CPU 戦」では、ストーリーで勝った相手の中から選んで、何度でも対局できます。強さと戦法は、人物ごとに決まっています。相手を「おまかせ」にすると、勝った相手の中から、対局のたびに 1 人が来ます。',
            '「手合割」で駒落ちも選べます。「駒を落とす側」を CPU にすると、自分に有利な形で練習できます。',
            'ストーリーで選んだ相手とは、別に覚えています。'
          ],
          shot: {
            id: 'cpu-free',
            scenario: 'cpu-free',
            actions: [{ type: 'click', target: mode('cpu') }],
            alt: '対 CPU 戦の設定の画面。勝った相手のギンタと、手合割・あなたの手番を選ぶ欄がある',
            highlights: marks(
              [css('.game-start-cpu-profile'), '勝った相手から選ぶ'],
              [css('.game-start-settings__cpu'), '手合割と、あなたの手番・名前']
            )
          }
        },
        {
          title: 'CPU と交代で指す',
          body: [
            '自分の駒はいつも手前に置かれ、下から上へ指します。後手のときは盤が回り、筋と段の数字の並びも逆になります。',
            'CPU の番は「CPU が考えています」と表示され、駒は動かせません。対 CPU 戦で「待った」を押すと、CPU の手と自分の手をまとめて戻します。ストーリーでは「待った」を使えません。',
            'ストーリーの対局では、人物が盤の上に大きく出て名乗ったり、王手や勝負どころで声をかけたりします。こもれび町の人物は、形勢が大きく動くと顔も変わります。盤を押せばすぐに消え、時計は止まりません。出したくないときは、「動き あり」を押して「動き なし」にします。'
          ],
          shot: {
            id: 'cpu-game',
            scenario: 'cpu-game',
            alt: '自分が後手の CPU との対局。盤の下に自分の帯と駒、上に CPU の帯がある',
            highlights: marks(
              [css('.player-band--sente .player-plate'), '相手の CPU とレベル'],
              [css('.player-band--gote .player-plate'), '自分（いつも手前）'],
              [css('.turn-indicator'), 'どちらの番か']
            )
          }
        }
      ]
    },
    {
      id: 'move',
      title: '駒を動かす',
      steps: [
        {
          title: '駒を選ぶ',
          body: [
            '手番側の駒を押すと、動けるマスに点が表示されます。相手の駒を取れるマスは色が付きます。',
            '選んだ駒をもう一度押すか、Esc キーを押すと選択を解除します。自分の別の駒を押すと選び直せます。'
          ],
          shot: {
            id: 'move-select',
            scenario: 'select-piece',
            alt: '角を選び、動けるマスが表示された盤面',
            highlights: marks(
              [button('８八 先手の角'), '選んだ駒'],
              [button('７七'), '点のあるマスに動けます'],
              [button('２二 後手の角'), '色の付いた相手の駒は取れます']
            )
          }
        },
        {
          title: 'つかんで動かす',
          body: [
            '駒は、マウスや指でつかんで、行き先のマスまで運んでも指せます。運んでいる間は、真下の動けるマスに濃い枠が付きます。',
            '動けないマスで離すと、駒は元の場所に戻ります。選んだままなので、続けて行き先のマスを押しても指せます。盤の外で離すと、選択を解除します。'
          ]
        },
        {
          title: '指すと手番が替わる',
          body: [
            '表示されたマスを押すと駒が動き、相手の番になります。指した手は右の「棋譜」に記録されます（画面の幅が狭い場合は盤の下）。'
          ],
          shot: {
            id: 'move-done',
            scenario: 'playing',
            alt: '▲７六歩 △３四歩 まで指した画面',
            highlights: marks(
              [css('.turn-indicator'), 'どちらの番かと手数'],
              [region('棋譜'), '指した手の記録'],
              [css('.player-plate[data-active="true"]'), '指す番の使用時間と、この手の考慮時間']
            )
          }
        }
      ]
    },
    {
      id: 'pieces',
      title: '駒ごとの動き方',
      intro:
        '丸の付いたマスが、その駒の行けるマスです。図は駒のまわりだけを切り出したもので、上が相手のいる側です。全部を覚えなくても、対局で駒を押せば、動けるマスに点が出ます。',
      steps: [
        {
          title: '前へ進む駒',
          body: ['3 つとも、後ろへは戻れません。桂馬だけは、間に駒があっても飛び越えて進めます。'],
          moves: [
            { type: 'pawn', name: '歩（ふ）', caption: '前へ 1 マス' },
            { type: 'lance', name: '香車（きょうしゃ）', caption: '前へまっすぐ、何マスでも' },
            {
              type: 'knight',
              name: '桂馬（けいま）',
              caption: '2 マス前の、1 つ左か 1 つ右'
            }
          ]
        },
        {
          title: 'まわりへ 1 マス動く駒',
          body: [
            '王様は、相手に追いつめられると負けになる、一番大事な駒です。盤の上では「王」や「玉」と書きます。'
          ],
          moves: [
            { type: 'king', name: '王様（おうさま）', caption: 'まわりのどこへでも 1 マス' },
            { type: 'gold', name: '金（きん）', caption: 'ななめ後ろ以外へ 1 マス' },
            { type: 'silver', name: '銀（ぎん）', caption: '前と、ななめ 4 方向へ 1 マス' }
          ]
        },
        {
          title: '遠くまで動く駒',
          body: [
            '何マスでも進めますが、駒は飛び越えられません。相手の駒があれば、そこで取って止まります。'
          ],
          moves: [
            { type: 'rook', name: '飛車（ひしゃ）', caption: 'たてとよこへ、何マスでも' },
            { type: 'bishop', name: '角（かく）', caption: 'ななめへ、何マスでも' }
          ]
        },
        {
          title: '成った駒の動き方',
          body: [
            '敵陣（奥の 3 段）に入ると、駒は裏返って「成る」ことができます。王様と金は成りません。',
            '飛車と角は、元の動きに加えて、まわりのどこへでも 1 マス動けるようになります。銀・桂馬・香車・歩は、金と同じ動きに変わります。'
          ],
          moves: [
            {
              type: 'rook',
              promoted: true,
              name: '龍（りゅう）',
              caption: '飛車の動きと、ななめへ 1 マス'
            },
            {
              type: 'bishop',
              promoted: true,
              name: '馬（うま）',
              caption: '角の動きと、前後左右へ 1 マス'
            },
            { type: 'silver', promoted: true, name: '成銀（なりぎん）', caption: '金と同じ' },
            { type: 'knight', promoted: true, name: '成桂（なりけい）', caption: '金と同じ' },
            { type: 'lance', promoted: true, name: '成香（なりきょう）', caption: '金と同じ' },
            { type: 'pawn', promoted: true, name: 'と（と金）', caption: '金と同じ' }
          ]
        }
      ]
    },
    {
      id: 'drop',
      title: '持ち駒を打つ',
      video: {
        id: 'drop-piece',
        title: '持ち駒の打ち方',
        scenario: 'drop-ready',
        poster: 'drop-select',
        chapters: [
          {
            title: '持ち駒を打つ',
            steps: [
              {
                action: {
                  type: 'click',
                  target: css('[aria-label="先手の持ち駒"] [aria-label="角 1枚"]')
                },
                narration:
                  '取った駒は駒台に置かれます。駒台の駒を押すと、打てるマスに点が付きます。',
                telop: { text: '取った駒は打って使えます', steps: 2 }
              },
              {
                action: { type: 'click', target: css('[aria-label="５五"]') },
                narration: '点の付いたマスを押すと、その駒を打てます。'
              }
            ]
          }
        ]
      },
      steps: [
        {
          title: '駒台の駒を選んで打つ',
          body: [
            '取った駒は自分の駒台に並びます。同じ駒が 2 枚以上あると、重なって枚数が出ます。手番のときに駒台の駒を押すと打てるマスに点が表示されるので、そのマスを押して打ちます。盤の駒と同じように、つかんで運んでも打てます。',
            '同じ筋に自分の歩がある場所への歩（二歩）、打ち歩詰め、行き所のない段への打ち込みはできません。打てないマスには点が表示されません。'
          ],
          shot: {
            id: 'drop-select',
            scenario: 'drop',
            alt: '持ち駒の角を選び、打てるマスが表示された盤面',
            highlights: marks(
              [
                css('[aria-label="先手の持ち駒"] .komadai__piece[data-held]'),
                '打つ持ち駒を選びます'
              ],
              [button('５五'), '点のあるマスに打てます']
            )
          }
        }
      ]
    },
    {
      id: 'promotion',
      title: '成る',
      video: {
        id: 'promotion-choice',
        title: '成るかどうかの選び方',
        scenario: 'select-piece',
        poster: 'promotion-dialog',
        chapters: [
          {
            title: '成るかどうかを選ぶ',
            steps: [
              {
                action: { type: 'click', target: css('[aria-label^="２二 "]') },
                narration: '敵陣に入ると、成るかどうかを選ぶ画面が出ます。'
              },
              {
                action: { type: 'click', target: css('.promotion-choice[data-promote="true"]') },
                narration: '「成る」の駒を押すと、角が馬に成ります。',
                telop: { text: '成ると動ける方向が増えます' }
              }
            ]
          }
        ]
      },
      steps: [
        {
          title: '成るかどうかを選ぶ',
          body: [
            '成れる駒が敵陣（相手側の 3 段）に入る、敵陣の中で動く、敵陣から出るときは「成りますか？」と確認されます。「成る」か「成らない」の駒を押すと決まります。'
          ],
          shot: {
            id: 'promotion-dialog',
            scenario: 'promotion',
            alt: '角が敵陣に入るときの成りの確認ダイアログ',
            highlights: marks(
              [button('成る'), '駒を押すと「馬」に成る'],
              [button('成らない'), '駒を押すと角のまま進む']
            )
          }
        },
        {
          title: '自動で成る場合',
          body: [
            '歩と香が一番奥の段に、桂が奥の 2 段に進むと、その先に動けないため自動で成ります。画面に「自動で成りました」という通知が出て、数秒で消えます。'
          ],
          shot: {
            id: 'promotion-forced',
            scenario: 'forced-promotion',
            alt: '歩が自動で成り、通知が表示された画面',
            highlights: marks(
              [button('２一 先手のと'), '自動で「と」になった歩'],
              [css('.notice-toast'), '自動で成ったことの通知']
            )
          }
        }
      ]
    },
    {
      id: 'check',
      title: '王手と詰み',
      steps: [
        {
          title: '王手されたら防ぐ',
          body: [
            '王手されると画面上部に「王手されています」と表示され、王（後手は玉）のマスが赤くなります。',
            '王手を防ぐ手（王を逃げる、王手している駒を取る、間に駒を置く）しか指せません。'
          ],
          shot: {
            id: 'check-warning',
            scenario: 'check',
            alt: '先手の王が角に王手されている画面',
            highlights: marks(
              [css('.turn-indicator'), '王手の表示'],
              [button('５九 先手の王'), '王手されている王'],
              [button('９五 後手の角'), '王手している駒']
            )
          }
        },
        {
          title: '詰みで終局する',
          body: [
            '王手を防ぐ手がなくなると詰みで、対局が終わります。結果は対局履歴に保存されます。'
          ],
          shot: {
            id: 'checkmate-result',
            scenario: 'checkmate',
            alt: '詰みで終局し、結果が表示されたダイアログ',
            highlights: marks(
              [css('.game-result-stats'), '手数と使った時間'],
              [button('盤面を見る'), '最後の局面を確認する'],
              [css('[role="dialog"] [data-kind="primary"]'), '次の対局を始める']
            )
          }
        },
        {
          title: '最後の局面を確認する',
          body: [
            '「盤面を見る」を押すとダイアログが閉じ、終局した局面を確認できます。次の対局は画面上部の「新しい対局を始める」から始めます。'
          ],
          shot: {
            id: 'checkmate-board',
            scenario: 'checkmate',
            actions: [{ type: 'click', target: button('盤面を見る') }],
            alt: '詰みの局面を表示した画面',
            highlights: marks(
              [button('５二 後手の玉'), '詰まされた玉'],
              [button('５三 先手の銀'), '詰ませた駒'],
              [button('新しい対局を始める'), '次の対局を始める']
            )
          }
        }
      ]
    },
    {
      id: 'resign',
      title: '待った・投了・やり直し',
      steps: [
        {
          title: '待った（1 手戻す）',
          body: [
            '指し間違えたときは、画面上部の「待った」を押すと直前の 1 手を取り消せます。ストーリーとオンラインの対局では使えません。確認はなく、すぐに 1 手前の局面に戻ります。',
            '取った駒は元のマスに戻り、成った駒や打った持ち駒も元に戻ります。棋譜からも最後の 1 手が消え、手番が戻ります。続けて押せば何手でも戻せます。対局前と終局後、成るかどうかを選んでいる間は押せません。'
          ],
          shot: {
            id: 'undo-done',
            scenario: 'playing',
            actions: [{ type: 'click', target: button('待った') }],
            alt: '待ったで △３四歩 を取り消した直後の画面',
            highlights: marks(
              [button('待った'), '直前の 1 手を取り消す'],
              [region('棋譜'), '最後の 1 手（△３四歩）が消え、後手の番に戻る']
            )
          }
        },
        {
          title: 'ボタンの場所',
          body: [
            '対局をやめるときは、画面上部の「投了」か「初めからやり直す」を使います。どちらも確認してから実行します。'
          ],
          shot: {
            id: 'resign-buttons',
            scenario: 'playing',
            alt: 'ヘッダーの待った・投了・初めからやり直すボタン',
            highlights: marks(
              [button('待った'), '直前の 1 手を取り消す'],
              [button('投了'), '負けを認めて終局する'],
              [button('初めからやり直す'), '初期配置からやり直す']
            )
          }
        },
        {
          title: '投了する',
          body: [
            '「投了」を押して「投了する」を選ぶと、手番側の負けで終局し、結果が対局履歴に保存されます。「対局を続ける」で戻れます。'
          ],
          shot: {
            id: 'resign-confirm',
            scenario: 'resign-confirm',
            actions: [{ type: 'click', target: button('投了') }],
            alt: '投了の確認ダイアログ',
            highlights: marks(
              [button('投了する'), '投了して終局する'],
              [button('対局を続ける'), '投了せずに戻る']
            )
          }
        },
        {
          title: '初めからやり直す',
          body: [
            '「初めからやり直す」を押して「やり直す」を選ぶと、いまの局面と棋譜が消えて初期配置に戻ります。この対局は履歴に残りません。'
          ],
          shot: {
            id: 'reset-confirm',
            scenario: 'playing',
            actions: [{ type: 'click', target: button('初めからやり直す') }],
            alt: '初めからやり直すかを確認するダイアログ',
            highlights: marks(
              [button('やり直す'), '初期配置に戻す'],
              [button('キャンセル'), '対局に戻る']
            )
          }
        }
      ]
    },
    {
      id: 'attack',
      title: '利きを見る',
      steps: [
        {
          title: 'マスごとの利きの数を表示する',
          body: [
            '駒が次に動けるマスを、その駒の「利き」といいます。画面上部の「利き なし」を押すと「利き あり」になり、それぞれのマスに利いている駒の数が表示されます。もう一度押すと消えます。',
            '「▲」は先手の数でマスの左下に、「△」は後手の数でマスの右上に出ます。自分の駒があるマスの数は、その駒を守っている味方の数です。相手の数のほうが多いマスは、駒を取られやすい場所です。',
            '詰将棋でも使えます。切り替えは保存されます。'
          ],
          shot: {
            id: 'attack-display',
            scenario: 'playing',
            actions: [{ type: 'click', target: button('利き') }],
            alt: '盤のマスごとに、先手の利きの数が左下、後手の利きの数が右上に表示された画面',
            highlights: marks(
              [button('利き'), '利きの表示のあり・なしを切り替える'],
              [
                button('２二 後手の角 先手の利き1、後手の利き2'),
                '先手の角が 1 つ、後手の駒が 2 つ利いている'
              ]
            )
          }
        }
      ]
    },
    {
      id: 'repetition',
      title: '千日手',
      steps: [
        {
          title: '同じ局面が 4 回現れると終局する',
          body: [
            '盤上の駒、持ち駒、手番がすべて同じ局面が 4 回現れると千日手になり、引き分けで対局が終わります。',
            'ただし、一方が王手をかけ続けて千日手になった場合（連続王手の千日手）は、王手をかけた側の負けです。'
          ],
          shot: {
            id: 'repetition-result',
            scenario: 'repetition',
            alt: '千日手で引き分けになった結果のダイアログ',
            highlights: marks([css('.game-result-dialog'), '千日手の結果'])
          }
        }
      ]
    },
    {
      id: 'history',
      title: '棋譜と対局履歴',
      steps: [
        {
          title: '棋譜と対局履歴を見る',
          body: [
            '右の列の「棋譜」にはいまの対局の手が、その下の「対局履歴」には終わった対局の結果と統計が表示されます（画面の幅が狭い場合は盤の下に並びます）。対局中は対局履歴を閉じているので、見出しの「開く」で開きます。対局前と終局後は開いています。',
            '対局履歴はこのブラウザに新しい順で 100 件まで保存され、10 件ずつページを切り替えて見られます。統計は「勝敗」「終局の理由」「平均」の 3 つにまとめて表示し、「統計を隠す」で畳めます。',
            '棋譜は「▲７六歩」のように、先手（▲）・後手（△）、動かした先のマス、駒の名前の順に書きます。同じ種類の駒が 2 枚以上同じマスへ動けるときは、日本将棋連盟の決まりに従って「右」「左」「直」「上」「寄」「引」を付けて、どの駒かを区別します。'
          ],
          shot: {
            id: 'history-list',
            scenario: 'history',
            actions: [{ type: 'click', target: button('対局履歴を開く') }],
            alt: '12 局の対局履歴と統計が表示された画面',
            highlights: marks(
              [region('棋譜'), 'いまの対局の棋譜'],
              [css('.history-panel__stats'), 'これまでの対局の統計'],
              [css('.history-panel__row:first-child'), '対局ごとの結果（1 局が 1 行）']
            )
          }
        },
        {
          title: '棋譜を書き出す',
          body: [
            '「棋譜をコピー」で、いまの対局の棋譜を KIF 形式（多くの将棋ソフトが読める形式）でクリップボードにコピーします。「棋譜を保存」では、同じ内容を .kifu のファイル（文字コードは UTF-8）として保存します。',
            'まだ一手も指していないときは押せません。終わった対局の棋譜は、次の「対局を再生する」の画面から書き出せます。'
          ],
          shot: {
            id: 'kifu-export',
            scenario: 'playing',
            alt: '棋譜の下にある「棋譜をコピー」と「棋譜を保存」のボタン',
            highlights: marks(
              [button('棋譜をコピー'), 'クリップボードにコピー'],
              [button('棋譜を保存'), 'ファイルに保存']
            )
          }
        },
        {
          title: '対局を再生する',
          body: [
            '対局履歴の「再生」を押すと、その対局を 1 手ずつ見直せます。「1手進む」「1手戻る」やキーボードの ← → で 1 手ずつ、「最初へ」「最後へ」で端まで動きます。スライダーや右の棋譜の手を押すと、その手へ飛びます。',
            '再生しても、いまの対局の盤面は変わりません。この画面の「棋譜をコピー」「棋譜を保存」で、再生している対局の棋譜を書き出せます。棋譜を保存する前の古い記録には「再生」が出ません。'
          ],
          shot: {
            id: 'replay-dialog',
            scenario: 'history',
            actions: [
              { type: 'click', target: button('対局履歴を開く') },
              { type: 'click', target: css('.history-panel__replay') }
            ],
            alt: '終わった対局を再生している画面。盤の上下に持ち駒の帯、盤の下に操作のボタン、右に棋譜の一覧がある',
            highlights: marks(
              [css('.replay-dialog__controls'), '1 手ずつ進める・戻す'],
              [css('.replay-dialog__kifu'), '押した手へ飛ぶ'],
              [css('.replay-dialog .kifu-export'), 'この対局の棋譜を書き出す']
            )
          }
        },
        {
          title: '形勢のグラフを見る',
          body: [
            '再生の画面の「形勢を調べる」を押すと、CPU が 1 手ずつ形勢を調べ、折れ線のグラフにします。上へ行くほど先手（▲）、下へ行くほど後手（△）が有利です。手数の多い対局では時間がかかります。途中で「やめる」こともできます。',
            '◆ は、指した側が大きく損をした手です。グラフや「大きく動いた手」の手数を押すと、その局面へ飛びます。調べた結果は記録に残り、次からはすぐに出ます。CPU の見方なので、正しいとは限りません。'
          ],
          shot: {
            id: 'replay-situation',
            scenario: 'history',
            actions: [
              { type: 'click', target: button('対局履歴を開く') },
              { type: 'click', target: css('.history-panel__replay') }
            ],
            alt: '対局の再生の画面の右上に、形勢の折れ線グラフと、大きく動いた手の一覧がある',
            highlights: marks([css('.situation'), '1 手ごとの形勢と、大きく動いた手'])
          }
        },
        {
          title: '記録を削除する',
          body: [
            '各対局の「削除」でその 1 件を、「履歴をすべて削除」で全件を削除できます。どちらも確認してから削除し、元に戻せません。'
          ],
          shot: {
            id: 'history-delete',
            scenario: 'history',
            actions: [{ type: 'click', target: button('対局履歴を開く') }],
            alt: '対局履歴の削除ボタン',
            highlights: marks(
              [css('.history-panel__row:first-child .history-panel__delete'), 'この 1 件を削除'],
              [
                button('履歴をすべて削除'),
                'すべての記録を削除',
                // 下段のすぐ上に一覧の行が来るため、上へ広げず、丸数字は文字のない右下に置く（#100）
                { badge: 'bottom-right', pad: { top: 1 } }
              ]
            )
          }
        }
      ]
    },
    {
      id: 'tsume',
      title: '詰将棋を解く',
      steps: [
        {
          title: '問題を開いて始める',
          body: [
            '「遊び方を選ぶ」で「詰将棋」を押すと、第 1 問の開始のダイアログが出ます。「始める」を押すと、対局と同じ盤に問題が並び、時間を計り始めます。',
            '難易度は 5 段階です。「1分で解ければ 10級相当」のような目安は、世の中の問題集やサイトの目安に合わせたもので、段級位を認定するものではありません。',
            '対局に戻るときは、画面上部の「詰将棋」を押して、遊び方を選び直します。',
            '目安の時間の半分以内に解ければ「◎ 優秀」、目安以内なら「○ 目安以内」、それより長ければ「△ 目安超え」と評価します。'
          ],
          shot: {
            id: 'tsume-start',
            scenario: 'start',
            actions: [{ type: 'click', target: mode('tsume') }],
            alt: '詰将棋の開始のダイアログに、難易度・目安・最短の時間が表示された画面',
            highlights: marks(
              [css('.tsume-start'), '難易度と、時間と級の目安、最短の時間'],
              [button('始める'), '問題を出して、時間を計り始める']
            )
          }
        },
        {
          title: '駒を動かして答える',
          body: [
            '問題は 1 手詰から 13 手詰まであります。1 手詰は 1 手で、3 手詰は相手の手も数えて 3 手で、相手の玉を詰ませます。対局と同じように、駒か持ち駒を選んで行き先のマスを押すか、つかんで運ぶと答えになります。',
            '3 手詰からは、指した手が正しければ相手の駒が動いて応じ、その手が盤の上に表示されます。相手の駒が動いているあいだは指せません。動き終わったら、詰むまで続けて指してください。',
            '迷ったら「ヒントを見る」を押すと、次に動かす駒がわかります。続けて「行き先も見る」を押すと、行き先までわかります。ヒントは自分が指す 1 手につき 2 つで、使っても時間は止まりません。'
          ],
          shot: {
            id: 'tsume-problem',
            scenario: 'start',
            actions: [
              { type: 'click', target: mode('tsume') },
              { type: 'click', target: button('始める') },
              { type: 'click', target: css('.komadai__piece[data-held]') }
            ],
            alt: '詰将棋の第 1 問で、持ち駒の金を選び、打てるマスが表示された画面',
            highlights: marks(
              [css('.komadai__piece[data-held]'), '使う駒を選ぶ'],
              [button('２一 後手の玉'), '詰ませる相手の玉'],
              [css('.tsume__time'), '始めてからの時間'],
              [button('ヒントを見る'), '次の手のヒントを見る']
            )
          }
        },
        {
          title: '結果を見て次へ進む',
          body: [
            '玉が詰めば「正解！」と表示され、「次の問題」で先へ進めます。始めてから詰むまでの時間が、目安の時間・評価・使ったヒントの数とともに表示されます。問題ごとの最短の時間は、このブラウザに保存されます。',
            '詰まない王手には、相手が受けを 1 手指してみせ、「△同玉と取られて、詰みません。」のように理由が出ます。「もう一度」を押すと、同じ問題の初めの局面に戻ります。時間は止まらず、初めから計り続けます。'
          ],
          shot: {
            id: 'tsume-correct',
            scenario: 'start',
            actions: [
              { type: 'click', target: mode('tsume') },
              { type: 'click', target: button('始める') },
              { type: 'click', target: css('.komadai__piece[data-held]') },
              { type: 'click', target: button('２二') }
            ],
            alt: '詰将棋の第 1 問に正解し、結果と「次の問題」のボタンが表示された画面',
            highlights: marks(
              [css('.turn-indicator'), '答えの結果と、かかった時間・目安・評価・ヒントの数'],
              [button('次の問題'), '次の問題へ進む']
            )
          }
        },
        {
          title: '一覧から問題を選ぶ',
          body: [
            '「一覧から選ぶ」を押すと、手数ごとに問題の番号が並びます。解いた問題には、最短の時間・目安の時間・評価の印が付きます。ヒントを使って解いた問題には「ヒ1」のように、使った数も付きます。',
            '難易度を選ぶと、手数ごとの問題の数も変わります。絞り込んでいるあいだの「前の問題」「次の問題」は、その難易度の中で移ります。'
          ],
          shot: {
            id: 'tsume-list',
            scenario: 'start',
            actions: [
              { type: 'click', target: mode('tsume') },
              { type: 'click', target: button('始める') },
              { type: 'click', target: css('.komadai__piece[data-held]') },
              { type: 'click', target: button('２二') },
              { type: 'click', target: button('一覧から選ぶ') }
            ],
            alt: '問題の一覧のダイアログに、手数ごとの解いた数と、問題ごとの時間と目安が並んだ画面',
            highlights: marks(
              [css('.tsume-list__head label'), '難易度で絞り込む'],
              [css('.tsume-list__tabs'), '手数を選ぶ。解いた数と問題の数'],
              [css('.tsume-list__problems'), '問題の番号と、最短の時間・目安・評価']
            )
          }
        }
      ]
    }
  ]
}
