/** 画面と動画の撮影の設定値。値を変えると、画像や動画の撮り直しが必要になる */

/** 赤枠の余白の下限と上限（px）。負の値は、枠を要素の内側へ下げることを表す */
export const GUIDE_PAD_MIN = -5
export const GUIDE_PAD_MAX = 24

/** カメラが寄る・戻るのにかける秒数 */
export const GUIDE_CAMERA_MOVE_SECONDS = 1.2

/** カメラの倍率の上限（これより寄ると文字がぼやける） */
export const GUIDE_CAMERA_MAX_ZOOM = 2

/** zoom を省いたとき、対象が画面に占める割合（幅と高さの小さいほう） */
export const GUIDE_CAMERA_FILL = 0.6

/** テロップ 1 つの最大の文字数（空白を含む） */
export const GUIDE_TELOP_MAX_CHARS = 13

/** 動画 1 本あたりのテロップの最大の数 */
export const GUIDE_TELOP_MAX_PER_VIDEO = 3

/** テロップのフェードイン・フェードアウトの秒数 */
export const GUIDE_TELOP_FADE_SECONDS = 0.3

/** 読み上げが終わってから次の手順に進むまでの最小の間（秒） */
export const NARRATION_GAP_SECONDS = 0.3

/** 撮影時の画面サイズ（すべての画像で共通） */
export const GUIDE_VIEWPORT = { width: 1440, height: 900 } as const

/** アプリから見た画像の URL（vite の public/guide/images） */
export const GUIDE_IMAGE_URL_BASE = '/guide/images'

/** 動画の出力サイズ（録画は GUIDE_VIEWPORT の画面で行い、この大きさに縮める） */
export const GUIDE_VIDEO_SIZE = { width: 1280, height: 800 } as const

/** 動画の操作と操作の間の既定の待ち時間（秒） */
export const GUIDE_VIDEO_STEP_PAUSE = 1.2

/** アプリから見た動画の URL（vite の public/guide/videos） */
export const GUIDE_VIDEO_URL_BASE = '/guide/videos'

/** 字幕を読むのにかかる時間の目安（1 秒あたりの文字数） */
export const NARRATION_CHARS_PER_SECOND = 6
