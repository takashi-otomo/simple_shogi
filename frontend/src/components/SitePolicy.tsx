import './TermsText.css'

/** オンラインの対局の記録を、サーバーに残す日数。サーバーの設定とそろえる */
const GAME_LOG_DAYS = 180

export interface SitePolicyProps {
  /** 使われ方を Google Analytics に送っているか */
  sendsUsage: boolean
  /** オンラインの対局ができる版か */
  playsOnline: boolean
}

const Link = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
)

/** サイトポリシー。集めるものを変えるときは、ここの説明を先に直し、版（presentation/terms.ts）も改める */
export function SitePolicy({ sendsUsage, playsOnline }: SitePolicyProps) {
  return (
    <div className="terms-text">
      <h4>たずねないもの</h4>
      <p>
        {sendsUsage ? '' : '運営者は、個人情報を集めません。'}
        氏名・メールアドレス・住所などはたずねません。会員登録もありません。
      </p>

      <h4>このブラウザーの中に保存するもの</h4>
      <p>
        対局履歴と棋譜、入力した名前、設定、達成、ストーリーの進み、詰将棋の記録、読んだ規約の版は、このブラウザーの中だけに保存します。ブラウザーのデータを消すと、すべて消えます。外へ送るものは、下に書いたものだけです。
      </p>

      {sendsUsage && (
        <>
          <h4>使われ方の調べ（Google Analytics）</h4>
          <p>
            遊びやすくするために、Google Analytics で使われ方を調べています。選んだ遊び方、CPU
            の相手、対局の結果と手数、ストーリーでどのレベルや縛りまで進んだか、解いた詰将棋、遊び方や再生を開いたこと、どのページから来たか、端末とブラウザーの種類、画面の大きさ、言語、おおまかな地域を
            Google に送ります。IP アドレスも Google に届きます。Cookie
            で、同じブラウザーかどうかを見分けます。入力した名前と棋譜は Google
            に送りません。広告には使いません。
          </p>
          <p>
            <Link href="https://policies.google.com/technologies/partner-sites?hl=ja">
              Google での情報の扱い
            </Link>
            <br />
            <Link href="https://tools.google.com/dlpage/gaoptout?hl=ja">
              送らないようにする（Google のアドオン）
            </Link>
          </p>
        </>
      )}

      {playsOnline && (
        <>
          <h4>オンラインの対局の記録</h4>
          <p>
            {`使いやすくするために、棋譜、考慮時間、相手が見つかるまでの時間、通信が切れた回数、終わり方、画面の種類、操作の回数と速さをサーバーに残し、運営が使う Notion にも写します。だれが指したかは残しません。始まった時刻は 1 時間単位に丸め、記録は ${GAME_LOG_DAYS} 日で消します。`}
          </p>
          <p>
            続けて何度も申し込んだり送ったりするいたずらを防ぐために、IP
            アドレスを短い間だけ使います。記録には残しません。
          </p>

          <h4>ストーリーの勝ちの確かめと、進んだ人数</h4>
          <p>
            ストーリーの勝ちを確かめるときは、指し手をサーバーに送り、確かめた結果をこのブラウザーに返します。指し手はサーバーに残しません。
          </p>
          <p>
            難しさを見直すために、それぞれのレベルや縛りまで進んだ人数の合計だけを、サーバーに残します。だれが、いつ進んだかは残しません。合計は、期限を決めずに残します。
          </p>

          <h4>詰将棋を解いた人数</h4>
          <p>
            難しさを見直すために、詰将棋を何問解いたかごとの人数と、問題ごとに、始めた人・解いた人・ヒントなしで解いた人の数の合計だけを、サーバーに残します。数えるときに、どの問題を始めて解いたかをサーバーに送りますが、合計に足したら捨てます。だれが、いつ解いたかは残しません。合計は、期限を決めずに残します。
          </p>
        </>
      )}

      <h4>ほかの会社が扱うもの</h4>
      <p>画面を届けるために、配信会社の Cloudflare が IP アドレスなどを処理します。</p>
      <p>法令で求められた場合を除き、集めたものを、ここに書いた会社のほかに渡しません。</p>
    </div>
  )
}
