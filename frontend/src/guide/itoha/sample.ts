/** 見本の切り替え（?itoha=above で図の上、ほかは左下）。決まったら消す */
export const ITOHA_PLACE =
  new URLSearchParams(window.location.search).get('itoha') === 'above' ? 'above' : 'dock'
