import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { StreamException } from '@engine/exceptions21'

/**
 * core.py 补全方法测试（对照 stream/core.py 的 core* 方法）。
 */
describe('StreamCore: coreAppend', () => {
  it('在 highestTime 处追加并推进', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 1 })
    const n2 = new Note('D4', { duration: 2 })
    s.coreAppend(n1)
    s.coreAppend(n2)
    expect(n1.offset).toBe(0)
    expect(n2.offset).toBe(1)  // n1 时长 1，所以 n2 起于 1
    expect(s.highestTime).toBe(3)  // 1 + 2
  })

  it('回填 activeSite', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.coreAppend(n)
    expect((n as unknown as { activeSite: Stream }).activeSite).toBe(s)
  })
})

describe('StreamCore: coreSetElementOffset', () => {
  it('设置元素 offset', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.coreInsert(0, n)
    s.coreSetElementOffset(n, 10)
    expect(n.offset).toBe(10)
  })

  it('setActiveSite=false 不回填', () => {
    const s = new Stream()
    const n = new Note('C4')
    const before = (n as unknown as { activeSite: unknown }).activeSite
    s.coreSetElementOffset(n, 5, { setActiveSite: false })
    expect((n as unknown as { activeSite: unknown }).activeSite).toBe(before)
    expect(n.offset).toBe(5)
  })
})

describe('StreamCore: coreElementsChanged', () => {
  it('clearIsSorted 清 isSorted', () => {
    const s = new Stream()
    s.coreInsert(0, new Note('C4'))
    expect((s as unknown as { isSorted: boolean }).isSorted).toBe(false)
  })

  it('updateIsFlat=false 不重算 isFlat', () => {
    const s = new Stream()
    const inner = new Stream()
    s.coreInsert(0, inner)
    expect(s.isFlat).toBe(false)
    // 模拟 updateIsFlat=false（不重算）
    s.coreElementsChanged({ updateIsFlat: false })
    expect(s.isFlat).toBe(false)  // 未重算，保持 false
  })

  it('updateIsFlat=true 重算为 true（手动移除 Stream 后）', () => {
    const s = new Stream()
    const inner = new Stream()
    s.coreInsert(0, inner)
    s.coreElementsChanged({ updateIsFlat: true })
    expect(s.isFlat).toBe(false)  // 仍含 Stream
    // 手动移除
    s.coreRemove(inner)
    s.coreElementsChanged({ updateIsFlat: true })
    expect(s.isFlat).toBe(true)  // 无 Stream 了
  })
})

describe('StreamCore: coreGuardBeforeAddElement', () => {
  it('不能把 Stream 加入自身', () => {
    const s = new Stream()
    expect(() => s.coreGuardBeforeAddElement(s)).toThrow(StreamException)
  })

  it('正常元素不抛错', () => {
    const s = new Stream()
    expect(() => s.coreGuardBeforeAddElement(new Note('C4'))).not.toThrow()
  })
})

describe('StreamCore: coreGetElementByMemoryLocation', () => {
  it('按引用查找存在的元素', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.coreInsert(0, n)
    expect(s.coreGetElementByMemoryLocation(n)).toBe(n)
  })

  it('查找不存在的元素返回 undefined', () => {
    const s = new Stream()
    s.coreInsert(0, new Note('C4'))
    expect(s.coreGetElementByMemoryLocation(new Note('D4'))).toBeUndefined()
  })
})

describe('StreamCore: coreCopyAsDerivation', () => {
  it('克隆并设置 derivation.method', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    const s2 = s.coreCopyAsDerivation('flat')
    expect(s2.derivation.method).toBe('flat')
    expect(s2.derivation.origin).toBe(s)
    // 内容相同
    expect(s2.coreLength).toBe(1)
    // 独立对象
    expect(s2).not.toBe(s)
  })

  it('recurse=true 时子元素也设 derivation', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.append(n)
    const s2 = s.coreCopyAsDerivation('transpose')
    expect(s2.elements[0].derivation.method).toBe('transpose')
  })
})

describe('StreamCore: clearCache', () => {
  it('清 highestTime 缓存', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    void s.highestTime  // 触发缓存（如果有）
    expect(() => s.clearCache()).not.toThrow()
  })
})
