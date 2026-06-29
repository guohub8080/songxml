import { describe, it, expect } from 'vitest'
import { Derivation } from '@engine/derivation'
import { Note } from '@engine/note/Note'

describe('Derivation', () => {
  it('构造 + client', () => {
    const n = new Note('C4')
    const d = new Derivation(n)
    expect(d.client).toBe(n)
  })

  it('method 设置/获取', () => {
    const d = new Derivation()
    expect(d.method).toBeUndefined()
    d.method = '__deepcopy__'
    expect(d.method).toBe('__deepcopy__')
  })

  it('origin 设置/获取', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const d = new Derivation(n2)
    d.origin = n1
    expect(d.origin).toBe(n1)
  })

  it('chain 遍历衍生链', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    // n2 的 derivation 指向 n1
    const d2 = new Derivation(n2)
    d2.origin = n1
    // 直接覆盖 _derivation 私有字段
    ;(n2 as unknown as { _derivation: Derivation })._derivation = d2
    // d 从 n2 开始追溯
    const d = new Derivation()
    d.origin = n2
    const chain = Array.from(d.chain())
    expect(chain).toHaveLength(2)
    expect(chain[0]).toBe(n2)
    expect(chain[1]).toBe(n1)
  })

  it('rootDerivation 返回链的根', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const d2 = new Derivation(n2)
    d2.origin = n1
    expect(d2.rootDerivation).toBe(n1)
  })

  it('rootDerivation 无 origin 时返回 undefined', () => {
    const d = new Derivation()
    expect(d.rootDerivation).toBeUndefined()
  })

  it('toString', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const d = new Derivation(n2)
    d.origin = n1
    d.method = 'manual'
    const s = d.toString()
    expect(s).toContain('via')
    expect(s).toContain("'manual'")
  })

  it('toString 无 origin/method', () => {
    const d = new Derivation()
    const s = d.toString()
    expect(s).toContain('None')
    expect(s).not.toContain('via')
  })
})
