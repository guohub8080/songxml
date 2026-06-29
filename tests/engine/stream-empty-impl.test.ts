import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'

/**
 * 分析/变体方法空实现测试。
 * 对照参考实现：这些方法存在但不抛错。
 */
describe('analyze（空实现，不抛错）', () => {
  it('返回 undefined', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(s.analyze('key')).toBeUndefined()
  })
})

describe('melodicIntervals（空实现，不抛错）', () => {
  it('返回空数组', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(s.melodicIntervals()).toEqual([])
  })
})

describe('attachIntervalsBetweenStreams（空实现，不抛错）', () => {
  it('不抛错', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(() => s.attachIntervalsBetweenStreams(new Stream())).not.toThrow()
  })
})

describe('attachMelodicIntervals（空实现，不抛错）', () => {
  it('不抛错', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(() => s.attachMelodicIntervals()).not.toThrow()
  })
})

describe('activateVariants（空实现，不抛错）', () => {
  it('不抛错', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(() => s.activateVariants()).not.toThrow()
  })
})

describe('showVariantAsOssialikePart（空实现，不抛错）', () => {
  it('不抛错', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(() => s.showVariantAsOssialikePart()).not.toThrow()
  })
})
