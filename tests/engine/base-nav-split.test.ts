import { describe, it, expect } from 'vitest'
import { SongXmlObject } from '@engine/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Stream } from '@engine/stream/base'
import { Measure } from '@engine/stream/measure'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'

class TestObj extends SongXmlObject {
  override classSortOrder = 20
  override get quarterLength(): number { return 1 }
  override toElement(): ReactElement { return el('test') }
}

describe('SongXmlObject: next/previous（对照 base.py）', () => {
  it('next 无 activeSite 返回 undefined', () => {
    expect(new TestObj().next()).toBeUndefined()
  })
  it('next 取下一个元素', () => {
    const s = new Stream()
    const a = new Note('C4'); const b = new Note('D4')
    s.append(a)
    s.append(b)
    expect(a.next()).toBe(b)
  })
  it('next 按类名过滤', () => {
    const s = new Stream()
    const a = new Note('C4'); const r = new Rest(); const b = new Note('D4')
    s.append(a); s.append(r); s.append(b)
    expect(a.next('Note')).toBe(b)  // 跳过 Rest
  })
  it('previous 取上一个', () => {
    const s = new Stream()
    const a = new Note('C4'); const b = new Note('D4')
    s.append(a); s.append(b)
    expect(b.previous()).toBe(a)
  })
})

describe('SongXmlObject: getContextByClass（对照 base.py）', () => {
  it('沿 Stream 查找某类', () => {
    const s = new Stream()
    const ts = new TimeSignature({ beats: 4, beatType: 4 })
    const n = new Note('C4')
    s.append(ts); s.append(n)
    expect(n.getContextByClass('TimeSignature')).toBe(ts)
  })
  it('无 activeSite 返回 undefined', () => {
    expect(new TestObj().getContextByClass('Note')).toBeUndefined()
  })
  it('getAllContextsByClass 返回全部匹配', () => {
    const s = new Stream()
    const n1 = new Note('C4'); const r = new Rest(); const n2 = new Note('D4')
    s.append(n1); s.append(r); s.append(n2)
    const notes = n1.getAllContextsByClass('Note')
    expect(notes.length).toBe(2)
  })
})

describe('SongXmlObject: clearCache/wellFormed/containerHierarchy', () => {
  it('clearCache 不抛错', () => {
    expect(() => new TestObj().clearCache()).not.toThrow()
  })
  it('wellFormed 默认 true', () => {
    expect(new TestObj().wellFormed()).toBe(true)
  })
  it('containerHierarchy 返回容器链', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.append(n)
    const chain = n.containerHierarchy()
    expect(chain).toContain(s)
  })
})

describe('SongXmlObject: measureNumber/beat（对照 base.py）', () => {
  it('measureNumber 从 Measure.number 取', () => {
    const m = new Measure()
    m.number = 5
    const n = new Note('C4')
    m.append(n)
    expect(n.measureNumber).toBe(5)
  })
  it('measureNumber 无 Measure 返回 undefined', () => {
    expect(new TestObj().measureNumber).toBeUndefined()
  })
  it('beat 从 TimeSignature 推导', () => {
    const m = new Measure()
    m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    const n = new Note('C4', { duration: 1 })
    m.append(n)
    // append 设 offset=0，手动改成 2 模拟第3拍
    n.offset = 2
    expect(n.beat).toBe(2)  // offset 2 / beatQl 1 = 2
  })
})

describe('SongXmlObject: split（对照 base.py）', () => {
  it('splitAtQuarterLength 基类返回自身两份', () => {
    const o = new TestObj()
    const { left, right } = o.splitAtQuarterLength(0.5)
    expect(left).toBe(o)
    expect(right).toBe(o)
  })
  it('splitByQuarterLengths 空数组返回自身', () => {
    const o = new TestObj()
    expect(o.splitByQuarterLengths([])).toEqual([o])
  })
  it('splitAtDurations 基类返回自身', () => {
    const o = new TestObj()
    const { left } = o.splitAtDurations()
    expect(left).toBe(o)
  })
})

describe('SongXmlObject: write/show', () => {
  it('show 返回字符串', () => {
    const o = new TestObj()
    expect(typeof o.show()).toBe('string')
  })
})
