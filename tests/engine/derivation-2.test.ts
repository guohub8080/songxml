import { describe, it, expect } from 'vitest'
import { Derivation, derivationMethod } from '@engine/derivation'
import { Note } from '@engine/note/Note'
import type { SongXmlObject } from '@engine/base'

describe('Derivation: originId（对照 derivation.py:305）', () => {
  it('origin 设置后 originId 非空', () => {
    const origin = new Note('C4')
    const d = new Derivation()
    d.origin = origin
    expect(d.originId).toBeDefined()
    expect(typeof d.originId).toBe('number')
  })

  it('同一 origin 对象的 originId 稳定', () => {
    const origin = new Note('C4')
    const d1 = new Derivation(); d1.origin = origin
    const d2 = new Derivation(); d2.origin = origin
    expect(d1.originId).toBe(d2.originId)
  })

  it('不同 origin 对象的 originId 不同', () => {
    const o1 = new Note('C4')
    const o2 = new Note('D4')
    const d1 = new Derivation(); d1.origin = o1
    const d2 = new Derivation(); d2.origin = o2
    expect(d1.originId).not.toBe(d2.originId)
  })

  it('origin 设为 undefined 时 originId 也 undefined', () => {
    const d = new Derivation()
    d.origin = new Note('C4')
    d.origin = undefined
    expect(d.originId).toBeUndefined()
  })
})

describe('derivationMethod 包装器（对照 derivation.py:36）', () => {
  it('包装的方法自动设置 result.derivation.origin/method', () => {
    const owner = new Note('C4') as SongXmlObject
    // 一个返回新 Note 的方法，用 derivationMethod 包装
    const allGreen = derivationMethod(function (this: SongXmlObject) {
      return new Note('D4') as unknown as SongXmlObject
    }, 'allGreen')
    const result = allGreen.call(owner)
    expect(result.derivation.origin).toBe(owner)
    expect(result.derivation.method).toBe('allGreen')
  })
})
