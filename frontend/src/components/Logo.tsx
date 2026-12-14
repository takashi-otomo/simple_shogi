import './Logo.css'

/**
 * アプリのロゴ。favicon と同じ public/favicon.svg（毛筆の「王」の駒）を使い、ロゴの絵をここ 1 か所にまとめる。
 * 画像は 64×64 の正方形なので、幅と高さは同じ値にする
 */
export const LOGO_SRC = `${import.meta.env.BASE_URL}favicon.svg`

export interface LogoProps {
  /** 高さ（px）。既定は 32 */
  size?: number
}

export function Logo({ size = 32 }: LogoProps) {
  // 飾りとして扱う（alt=""）。ブランド名は隣の文字で読み上げる
  return <img className="logo" src={LOGO_SRC} alt="" width={size} height={size} />
}
