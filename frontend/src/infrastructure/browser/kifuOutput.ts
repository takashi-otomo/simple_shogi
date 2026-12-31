import type { ClipboardWriter, TextFileSaver } from '../../application/ports/kifuOutput'
import { saveBlob } from './saveBlob'

/** 利用者の操作の直後でないと拒否するブラウザがあるので、書き込みの前に別の処理を待たない */
export function createClipboardWriter(): ClipboardWriter {
  return {
    async write(text) {
      await navigator.clipboard.writeText(text)
    }
  }
}

/** ブラウザのダウンロードとして、UTF-8 で保存する */
export function createBrowserFileSaver(): TextFileSaver {
  return {
    save(fileName, text) {
      saveBlob(fileName, new Blob([text], { type: 'text/plain;charset=utf-8' }))
    }
  }
}
