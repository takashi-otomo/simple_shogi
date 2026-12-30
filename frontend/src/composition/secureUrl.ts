/**
 * http で開かれたときに移る先。移らなくてよければ null。
 * オンラインの版は、勝ち進みの署名を確かめる機能が保護された通信でしか使えず、http のままでは起動できない
 */
export function secureUrl(href: string, isSecure: boolean, online: boolean): string | null {
  if (isSecure || !online || !href.startsWith('http://')) return null
  return href.replace('http://', 'https://')
}
