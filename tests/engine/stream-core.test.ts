import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Barline } from '@engine/bar/Barline'

/**
 * core.py 完整翻译测试（叶子模块 StreamCore 的底层操作）。
 * 对照 stream/core.py 的 coreInsert/coreStoreAtEnd/coreRemove/coreReplace。
 */
describe('StreamCore: coreInsert', () => {
  it('设置元素 offset', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.coreInsert(5, n)
    expect(n.offset).toBe(5)
  })

  it('回填 activeSite', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.coreInsert(0, n)
    expect((n as unknown as { activeSite: Stream }).activeSite).toBe(s)
  })

  it('插入 Stream 子元素时置 isFlat = false', () => {
    const outer = new Stream()
    const inner = new Stream()
    outer.coreInsert(0, inner)
    expect(outer.isFlat).toBe(false)
  })

  it('置 isSorted = false', () => {
    const s = new Stream()
    s.coreInsert(0, new Note('C4'))
    expect((s as unknown as { isSorted: boolean }).isSorted).toBe(false)
  })
})

describe('StreamCore: coreStoreAtEnd', () => {
  it('存到 _endElements', () => {
    const s = new Stream()
    const bar = new Barline('final')
    s.coreStoreAtEnd(bar)
    expect(s.endElements.length).toBe(1)
    expect(s.endElements[0]).toBe(bar)
  })

  it('不影响主体元素', () => {
    const s = new Stream()
    s.coreInsert(0, new Note('C4'))
    s.coreStoreAtEnd(new Barline('final'))
    expect(s.coreLength).toBe(1)  // 主体只有 Note
    expect(s.length).toBe(2)     // 总数含末尾
  })
})

describe('StreamCore: coreRemove', () => {
  it('从主体移除', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.coreInsert(0, n)
    expect(s.coreRemove(n)).toBe(true)
    expect(s.coreLength).toBe(0)
  })

  it('从末尾移除', () => {
    const s = new Stream()
    const bar = new Barline('final')
    s.coreStoreAtEnd(bar)
    expect(s.coreRemove(bar)).toBe(true)
    expect(s.endElements.length).toBe(0)
  })

  it('不存在的元素返回 false', () => {
    const s = new Stream()
    expect(s.coreRemove(new Note('C4'))).toBe(false)
  })
})

describe('StreamCore: coreReplace', () => {
  it('替换主体元素，继承 offset', () => {
    const s = new Stream()
    const old = new Note('C4')
    s.coreInsert(7, old)
    const fresh = new Note('D4')
    expect(s.coreReplace(old, fresh)).toBe(true)
    expect(fresh.offset).toBe(7)  // 继承 offset
    expect(s.elements[0]).toBe(fresh)
  })

  it('替换末尾元素', () => {
    const s = new Stream()
    const oldBar = new Barline('final')
    s.coreStoreAtEnd(oldBar)
    const newBar = new Barline('double')
    expect(s.coreReplace(oldBar, newBar)).toBe(true)
    expect(s.endElements[0]).toBe(newBar)
  })

  it('不存在的元素返回 false', () => {
    const s = new Stream()
    expect(s.coreReplace(new Note('C4'), new Note('D4'))).toBe(false)
  })
})

describe('StreamCore: allElements / coreLength', () => {
  it('allElements 含主体+末尾', () => {
    const s = new Stream()
    s.coreInsert(0, new Note('C4'))
    s.coreStoreAtEnd(new Barline('final'))
    expect(s.allElements.length).toBe(2)
  })

  it('coreLength 只数主体', () => {
    const s = new Stream()
    s.coreInsert(0, new Note('C4'))
    s.coreInsert(1, new Rest())
    s.coreStoreAtEnd(new Barline('final'))
    expect(s.coreLength).toBe(2)
    expect(s.length).toBe(3)
  })
})
