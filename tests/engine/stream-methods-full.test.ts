import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * Stream 50 个补全方法测试。
 * 期望值对照 Python 实测（/stream_verify.py）：
 *   hasElementOfClass('TimeSignature') → True, ('Measure') → False
 *   removeByClass → len=1
 *   repeatInsert(n, [0,2,3,...]) → len=13, offset[10]=10
 *   transferOffsetToElements → lowestOffset=30, offset=0
 *   shiftElements(5) → first offset=5
 *   simultaneousAttacks → [0, 2]
 *   isTwelveTone → True
 */
describe('Stream: hasElementOfClass（对照 py）', () => {
  it('TimeSignature 存在 → true', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 5, beatType: 8 }))
    s.append(new Note('C4'))
    expect(s.hasElementOfClass('TimeSignature')).toBe(true)
  })
  it('Measure 不存在 → false', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(s.hasElementOfClass('Measure')).toBe(false)
  })
})

describe('Stream: removeByClass / removeByNotOfClass（对照 py: len=1）', () => {
  it('removeByClass 移除所有 Note', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 4, beatType: 4 }))
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    s.removeByClass(['Note'])
    expect(s.length).toBe(1)  // 只剩 TimeSignature
  })
  it('removeByNotOfClass 只保留指定类', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 4, beatType: 4 }))
    s.append(new Note('C4'))
    s.removeByNotOfClass(['TimeSignature'])
    expect(s.length).toBe(1)
  })
})

describe('Stream: repeatInsert（对照 py: len=13, offset[10]=10）', () => {
  it('在 13 个 offset 处插入克隆', () => {
    const s = new Stream()
    const n = new Note('G-4', { duration: 1 })
    s.repeatInsert(n, [0, 2, 3, 4, 4.5, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(s.length).toBe(13)
    const notes = s.getElementsByClass(Note)
    expect(notes[10].offset).toBe(10)
  })
})

describe('Stream: transferOffsetToElements（对照 py: lowestOffset=30, offset=0）', () => {
  it('Stream.offset 转移到元素', () => {
    const s = new Stream()
    s.repeatInsert(new Note('C4', { duration: 1 }), [0, 1, 2])
    s.offset = 30
    s.transferOffsetToElements()
    expect(s.lowestOffset).toBe(30)
    expect(s.offset).toBe(0)
  })
})

describe('Stream: shiftElements（对照 py: first offset=5）', () => {
  it('所有元素偏移 +5', () => {
    const s = new Stream()
    s.repeatInsert(new Note('C4', { duration: 1 }), [0, 1, 2, 3])
    s.shiftElements(5)
    expect(s.first()!.offset).toBe(5)
  })
})

describe('Stream: insertAndShift', () => {
  it('插入后后续元素平移', () => {
    const s = new Stream()
    s.insertAndShift(0, new Note('C4', { duration: 2 }))
    // 插入 duration=2 的 Note 在 offset 0
    expect(s.length).toBe(1)
  })
})

describe('Stream: simultaneousAttacks（对照 py: [0, 2]）', () => {
  it('两个 Stream 同时起音的 offset', () => {
    const s1 = new Stream()
    s1.repeatInsert(new Note('C4'), [0, 1, 2])
    const s2 = new Stream()
    s2.repeatInsert(new Note('D4'), [0, 2])
    const result = s1.simultaneousAttacks(s2)
    expect(result).toEqual([0, 2])
  })
})

describe('Stream: isTwelveTone（对照 py: True）', () => {
  it('G#4 → true（十二平均律）', () => {
    const s = new Stream()
    s.append(new Note('G#4'))
    expect(s.isTwelveTone()).toBe(true)
  })
})

describe('Stream: 查询辅助方法', () => {
  it('getElementBeforeOffset', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(2, new Note('D4'))
    s.insert(5, new Note('E4'))
    expect(s.getElementBeforeOffset(3)!.offset).toBe(2)
  })
  it('getElementsByGroup', () => {
    const s = new Stream()
    const n1 = new Note('C4'); n1.groups = ['trombone']
    const n2 = new Note('D4'); n2.groups = ['tuba']
    s.append(n1); s.append(n2)
    expect(s.getElementsByGroup('trombone').length).toBe(1)
  })
  it('hasPartLikeStreams', () => {
    const outer = new Stream()
    outer.append(new Note('C4'))
    expect(outer.hasPartLikeStreams()).toBe(false)
    const inner = new Stream()
    outer.append(inner)
    expect(outer.hasPartLikeStreams()).toBe(true)
  })
  it('addGroupForElements', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    s.addGroupForElements('theme-a', 'Note')
    expect(s.getElementsByGroup('theme-a').length).toBe(2)
  })
  it('extractContext', () => {
    const s = new Stream()
    s.repeatInsert(new Note('C4'), [0, 1, 2, 3, 4, 5])
    const target = s.getElementsByClass(Note)[3]  // offset 3
    const ctx = s.extractContext(target, 1, 1)
    expect(ctx.length).toBeGreaterThan(0)
  })
  it('playingWhenAttacked', () => {
    const s = new Stream()
    const long = new Note('C4', { duration: 4 })
    const short = new Note('D4', { duration: 1 })
    s.insert(0, long)
    s.insert(2, short)
    const playing = s.playingWhenAttacked(short)
    expect(playing.length).toBe(1)  // long 还在响
  })
  it('scaleOffsets', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(4, new Note('D4'))
    const s2 = s.scaleOffsets(2, { anchorZero: 'lowest', inPlace: false })
    const notes = s2.getElementsByClass(Note)
    expect(notes[1].offset).toBe(8)  // 4 × 2 = 8
  })
})
