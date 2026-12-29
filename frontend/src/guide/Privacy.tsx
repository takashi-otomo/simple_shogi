import { PRIVACY_SECTION, sectionId } from './privacySection'

/** オンラインの対局の記録を、サーバーに残す日数。サーバーの設定とそろえる */
const GAME_LOG_DAYS = 180

/** 個人情報の章。集めるものを変えるときは、ここの説明を先に直す */
export function Privacy({
  sendsUsage,
  playsOnline
}: {
  /** 使われ方を Google Analytics に送っているか */
  sendsUsage: boolean
  /** オンラインの対局ができる版か */
  playsOnline: boolean
}) {
  return (
    <section id={sectionId(PRIVACY_SECTION.id)} className="guide__section guide__privacy">
      <h3 className="guide__section-title">{PRIVACY_SECTION.title}</h3>
      {sendsUsage ? (
        <>
          <p>
            遊びやすくするために、Google Analytics で使われ方を調べています。選んだ遊び方、CPU
            の相手、対局の結果と手数、解いた詰将棋、遊び方や再生を開いたこと、どのページから来たか、端末とブラウザーの種類、画面の大きさ、言語、おおまかな地域を
            Google に送ります。IP アドレスも Google に届きます。Cookie
            で、同じブラウザーかどうかを見分けます。
          </p>
          <p>
            入力した名前と棋譜は Google
            に送りません。対局履歴と設定は、このブラウザーの中だけに保存します。広告には使いません。画面を届けるために、配信会社の
            Cloudflare も IP アドレスなどを処理します。
          </p>
          <p>
            <a
              href="https://policies.google.com/technologies/partner-sites?hl=ja"
              target="_blank"
              rel="noreferrer"
            >
              Google での情報の扱い
            </a>
            <br />
            <a
              href="https://tools.google.com/dlpage/gaoptout?hl=ja"
              target="_blank"
              rel="noreferrer"
            >
              送らないようにする（Google のアドオン）
            </a>
          </p>
        </>
      ) : (
        <p>
          運営者は、個人情報を集めません。対局履歴と設定は、このブラウザーの中だけに保存します。画面を届けるために、配信会社の
          Cloudflare が IP アドレスなどを処理します。
        </p>
      )}
      {playsOnline && (
        <p>
          {`オンラインの対局では、使いやすくするために、棋譜、考慮時間、相手が見つかるまでの時間、通信が切れた回数、終わり方、画面の種類、操作の回数と速さをサーバーに残し、運営が使う Notion にも写します。だれが指したかは残しません。始まった時刻は 1 時間単位に丸め、記録は ${GAME_LOG_DAYS} 日で消します。`}
        </p>
      )}
    </section>
  )
}
