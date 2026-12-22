/** 文字列をファイルとして保存する */
export interface TextFileSaver {
  save(fileName: string, text: string): void
}

export interface ClipboardWriter {
  /** 書き込めなければ、失敗した Promise を返す */
  write(text: string): Promise<void>
}
