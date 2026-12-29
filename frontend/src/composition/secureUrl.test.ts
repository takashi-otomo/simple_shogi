import { describe, expect, it } from 'vitest'
import { secureUrl } from './secureUrl'

describe('保護された通信への移動', () => {
  it('オンラインの版を http で開いたら、道や招待の文字を残して https に移す', () => {
    expect(secureUrl('http://example.com/a?b=1#c', false, true)).toBe('https://example.com/a?b=1#c')
  })

  it('すでに保護されているとき（https・localhost）は移さない', () => {
    expect(secureUrl('https://example.com/', true, true)).toBeNull()
    expect(secureUrl('http://localhost:8080/', true, true)).toBeNull()
  })

  it('オンラインでない版は、http のままでも動くので移さない', () => {
    expect(secureUrl('http://192.168.0.2:8080/', false, false)).toBeNull()
  })
})
