/** 招待の画像に書く内容 */
export interface InvitationCard {
  readonly title: string
  /** QR コードの行ごとの点。true が黒 */
  readonly modules: readonly (readonly boolean[])[]
  /** QR コードの下に書く文 */
  readonly lines: readonly string[]
  readonly link: string
}

/** 招待を、文と QR コードの画像で相手に渡す窓口 */
export interface InvitationSender {
  /** スマホかタブレットか。共有先のアプリの開き方が変わる */
  readonly onPhone: boolean
  /** 招待の画像（PNG）を作る。作れなければ、失敗した Promise を返す */
  draw(card: InvitationCard): Promise<Blob>
  save(image: Blob): void
  /** 画像をクリップボードに入れる。できなければ、失敗した Promise を返す */
  copy(image: Blob): Promise<void>
  /** 端末の共有の画面で、文と画像を渡す。使えない端末では null */
  share: ((text: string, image: Blob | null) => Promise<void>) | null
}
