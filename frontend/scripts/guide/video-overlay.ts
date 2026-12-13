/**
 * 操作動画に写す仮想カーソルと、クリックの波紋。
 * `addInitScript` に渡す文字列として export する。
 * tsx の変換が関数に補助コードを足すとブラウザ側で動かないことがあるため、関数ではなく文字列にする。
 */

/** カーソルが目標へ動くのにかける時間（ミリ秒）。script 内の transition と合わせる */
export const CURSOR_MOVE_MS = 600

export const OVERLAY_SCRIPT = `(() => {
  const install = () => {
    if (document.querySelector('[data-guide-cursor]')) return
    const cursor = document.createElement('div')
    cursor.setAttribute('data-guide-cursor', '')
    cursor.setAttribute('aria-hidden', 'true')
    cursor.style.cssText =
      'position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;' +
      'pointer-events:none;transition:transform ${CURSOR_MOVE_MS}ms ease-in-out;' +
      'transform:translate(' + Math.round(window.innerWidth / 2) + 'px,' + Math.round(window.innerHeight / 2) + 'px)'
    cursor.innerHTML =
      '<svg width="22" height="22" viewBox="0 0 22 22" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M1.5 1.5 L1.5 17 L6 12.8 L9.2 20 L12.2 18.7 L9.1 11.6 L15.5 11.6 Z" ' +
      'fill="#fff" stroke="#000" stroke-width="1.5" stroke-linejoin="round"/></svg>'
    document.body.appendChild(cursor)
  }

  window.__guideMoveCursor = (x, y) => {
    const cursor = document.querySelector('[data-guide-cursor]')
    if (cursor) cursor.style.transform = 'translate(' + x + 'px,' + y + 'px)'
  }

  window.__guideRipple = (x, y) => {
    const ripple = document.createElement('div')
    ripple.setAttribute('data-guide-ripple', '')
    ripple.setAttribute('aria-hidden', 'true')
    ripple.style.cssText =
      'position:fixed;width:40px;height:40px;box-sizing:border-box;border-radius:50%;' +
      'border:4px solid #EF4444;background:rgba(239,68,68,.25);z-index:2147483646;' +
      'pointer-events:none;left:' + (x - 20) + 'px;top:' + (y - 20) + 'px'
    document.body.appendChild(ripple)
    const animation = ripple.animate(
      [
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(1.8)', opacity: 0 }
      ],
      { duration: 500, easing: 'ease-out', fill: 'forwards' }
    )
    animation.onfinish = () => ripple.remove()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once: true })
  } else {
    install()
  }
})()`
