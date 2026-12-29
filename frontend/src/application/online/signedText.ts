/** サーバーの署名が付いた記録を読む。中身はだれでも読めるが、書き換えると署名が合わなくなる */

/** 記録の種類。ほかの種類の記録を、差し替えて使えないようにする */
export type SignedKind = 'ticket' | 'proof'

export const SIGNING = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' } as const

const toBytes = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) =>
    char.charCodeAt(0)
  )

/** 署名の対象にするバイト列 */
export const signedBytes = (kind: SignedKind, body: string): Uint8Array<ArrayBuffer> =>
  new TextEncoder().encode(`${kind}.${body}`)

/** @param text 公開鍵。「x.y」の形 */
export function importPublicKey(text: string): Promise<CryptoKey> {
  const [x, y] = text.split('.')
  return crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y }, SIGNING, false, [
    'verify'
  ])
}

/** 署名が正しければ中身を返す。書き換えられていれば null */
export async function openSigned<T>(
  kind: SignedKind,
  text: string,
  key: CryptoKey
): Promise<T | null> {
  const [body, mac, ...rest] = text.split('.')
  if (!body || !mac || rest.length > 0) return null
  try {
    if (!(await crypto.subtle.verify(SIGNING, key, toBytes(mac), signedBytes(kind, body)))) {
      return null
    }
    return JSON.parse(new TextDecoder().decode(toBytes(body))) as T
  } catch {
    return null
  }
}
