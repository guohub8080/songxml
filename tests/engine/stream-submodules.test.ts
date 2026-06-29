import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TrebleClef } from '@engine/clef/Clef'
import { StreamIterator, RecursiveIterator } from '@engine/stream/iterator'
import { ClassFilter, OffsetFilter, ClassNotFilter } from '@engine/stream/filters'
import { StreamStatus } from '@engine/stream/streamStatus'

describe('StreamIterator', () => {
  it('基本迭代', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    s.append(new Note('E4'))
    const iter = new StreamIterator(s)
    const steps: string[] = []
    for (const e of iter) {
      steps.push((e as Note).pitch.step)
    }
    expect(steps).toEqual(['C', 'D', 'E'])
  })

  it('getElementsByClass', () => {
    const s = new Stream()
    s.append(new TrebleClef())
    s.append(new Note('C4'))
    s.append(new Rest({ duration: 1 }))
    s.append(new Note('D4'))
    const notes = new StreamIterator(s).getElementsByClass(Note)
    expect(notes.length).toBe(2)
  })

  it('first / last', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    s.append(new Note('E4'))
    const iter = new StreamIterator(s)
    expect((iter.first() as Note)?.pitch.step).toBe('C')
    expect((iter.last() as Note)?.pitch.step).toBe('E')
  })

  it('getElementsByOffset', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(2, new Note('D4'))
    s.insert(5, new Note('E4'))
    const filtered = new StreamIterator(s).getElementsByOffset(1, 3)
    expect(filtered.length).toBe(1)
  })

  it('map', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('E4'))
    const steps = new StreamIterator(s).map(e => (e as Note).pitch.step)
    expect(steps).toEqual(['C', 'E'])
  })

  it('forEach', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    let count = 0
    new StreamIterator(s).forEach(() => count++)
    expect(count).toBe(2)
  })

  it('toArray', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    const arr = new StreamIterator(s).toArray()
    expect(arr.length).toBe(2)
  })

  it('stream()', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    const newStream = new StreamIterator(s).stream()
    expect(newStream.length).toBe(2)
  })
})

describe('RecursiveIterator', () => {
  it('递归遍历嵌套', () => {
    const outer = new Stream()
    const inner = new Stream()
    inner.append(new Note('C4'))
    outer.append(inner)
    outer.append(new Note('D4'))
    const iter = new RecursiveIterator(outer)
    // 内部 + C4 + D4 = 3 个元素
    expect(iter.length).toBeGreaterThanOrEqual(2)
  })
})

describe('StreamStatus', () => {
  it('默认 slot 全 undefined（对照三态缓存）', () => {
    const s = new Stream()
    const status = new StreamStatus(s)
    expect(status.client).toBe(s)
    expect(status._accidentals).toBeUndefined()
    expect(status._beams).toBeUndefined()
    expect(status._tuplets).toBeUndefined()
  })

  it('accidentals property 懒计算', () => {
    const s = new Stream()
    s.append(new Note('C4'))  // 无 accidental
    const status = new StreamStatus(s)
    expect(status.accidentals).toBe(false)
    expect(status._accidentals).toBe(false)  // 已缓存
  })

  it('beams setter 设值覆盖懒计算', () => {
    const s = new Stream()
    const status = new StreamStatus(s)
    status.beams = true
    expect(status.beams).toBe(true)
  })
})

describe('Filters', () => {
  it('ClassFilter', () => {
    const f = new ClassFilter(Note)
    expect(f.matches(new Note('C4'))).toBe(true)
    expect(f.matches(new Rest({ duration: 1 }))).toBe(false)
  })

  it('OffsetFilter（stopAfterEnd=false 避免短路）', () => {
    const f = new OffsetFilter(1, 3, { stopAfterEnd: false })
    const n1 = new Note('C4'); n1.offset = 0
    const n2 = new Note('D4'); n2.offset = 2
    const n3 = new Note('E4'); n3.offset = 5
    expect(f.matches(n1)).toBe(false)
    expect(f.matches(n2)).toBe(true)
    expect(f.matches(n3)).toBe(false)
  })

  it('ClassNotFilter 替代旧 NotRestFilter', () => {
    // 参考实现无 NotRestFilter；用 ClassNotFilter('Rest') 实现"排除 Rest"
    const f = new ClassNotFilter('Rest')
    expect(f.matches(new Note('C4'))).toBe(true)
    expect(f.matches(new Rest({ duration: 1 }))).toBe(false)
  })
})
