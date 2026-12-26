import { describe, expect, it } from 'vitest'
import { UNIX_LAUNCHER, WINDOWS_LAUNCHER } from './launchers'

describe('起動用のファイル', () => {
  it('Windows 用は ASCII だけで、改行は CRLF', () => {
    expect(WINDOWS_LAUNCHER).toMatch(/^[\x20-\x7e\r\n]+$/)
    expect(WINDOWS_LAUNCHER.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
  })

  it('Mac 用は LF で、Homebrew の Node.js も探す', () => {
    expect(UNIX_LAUNCHER).toMatch(/^#!\/bin\/sh\n/)
    expect(UNIX_LAUNCHER).not.toContain('\r')
    expect(UNIX_LAUNCHER).toContain('/opt/homebrew/bin')
  })
})
