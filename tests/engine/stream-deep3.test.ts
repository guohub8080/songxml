import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Piano } from '@engine/instrument'

/**
 * 深化方法测试（对照 Python 实测）：
 *
 * getTimeSignatures（py: → Stream 含 1 个 TimeSignature）
 * getInstruments（py: → Stream 含 1 个 Instrument）
 * getInstrument（py: → Piano）
 * replace（py: replace(old,new) → 新元素替换）
 * stripTies（py: start+stop → 1 个 ql=4）
 * quantize（py: 0.33 → 0.25）
 */
describe('getTimeSignatures（对照 py: → 1 个 TimeSignature）', () => {
  it('返回含 TimeSignature 的 Stream', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 3, beatType: 4 }))
    s.append(new Note('C4'))
    const result = s.getTimeSignatures()
    expect(result.length).toBe(1)
  })
  it('无 TimeSignature 返回空', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(s.getTimeSignatures().length).toBe(0)
  })
})

describe('getInstruments/getInstrument（对照 py: → Piano）', () => {
  it('getInstruments 返回 Stream', () => {
    const s = new Stream()
    s.append(new Piano())
    s.append(new Note('C4'))
    expect(s.getInstruments().length).toBe(1)
  })
  it('getInstrument 返回第一个', () => {
    const s = new Stream()
    const p = new Piano()
    s.append(p)
    s.append(new Note('C4'))
    expect(s.getInstrument()).toBe(p)
  })
  it('无 Instrument 返回 undefined', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(s.getInstrument()).toBeUndefined()
  })
})

describe('replace（对照 py: 替换元素）', () => {
  it('替换并保持 offset', () => {
    const s = new Stream()
    const old = new Note('C4')
    const replacement = new Note('D4')
    s.append(old)
    s.replace(old, replacement)
    const notes = s.getElementsByClass(Note)
    expect(notes[0]).toBe(replacement)
    expect(notes[0].offset).toBe(0)
  })
})

describe('stripTies（对照 py: start+stop → 1 ql=4）', () => {
  it('合并 tie start + stop', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 2, tie: 'start' })
    const n2 = new Note('C4', { duration: 2, tie: 'stop' })
    s.append(n1)
    s.append(n2)
    const result = s.stripTies()
    const notes = result.getElementsByClass(Note)
    expect(notes.length).toBe(1)
    expect(notes[0].quarterLength).toBe(4)
  })
})

describe('quantize（对照 py: 0.33 → 0.25）', () => {
  it('量化到最近的 1/4 倍数', () => {
    const s = new Stream()
    const n1 = new Note('C4'); n1.offset = 0
    const n2 = new Note('D4'); n2.offset = 0.33
    const n3 = new Note('E4'); n3.offset = 0.5
    s.insert(0, n1); s.insert(0.33, n2); s.insert(0.5, n3)
    s.quantize({ divisors: [4], inPlace: true })
    expect(n1.offset).toBe(0)
    expect(n2.offset).toBe(0.25)  // 0.33 → 最近的 0.25
    expect(n3.offset).toBe(0.5)
  })
})
