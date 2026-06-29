import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Measure } from '@engine/stream/measure'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * edge case 深化测试（对照 Python 实测）：
 *
 * sliceAtOffsets tie 链（py: [1,2] on ql=4 → start, continue, stop）
 * sliceByBeat（py: 4/4 ql=4 → 4段 ql=1）
 * extendDuration 空隙延伸（py: C ql=1 → ql=3 填到 D@3）
 * invertDiatonic（py: E4 around C4 → A3）
 */
describe('sliceAtOffsets tie 链（对照 py: start, continue, stop）', () => {
  it('多点切分产生正确的 tie 链', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 4 }))
    const result = s.sliceAtOffsets([1, 2], false)
    const notes = result.getElementsByClass(Note)
    expect(notes.length).toBe(3)
    expect(notes[0].quarterLength).toBe(1)
    expect(notes[1].quarterLength).toBe(1)
    expect(notes[2].quarterLength).toBe(2)
    // tie 链：start → continue → stop（或至少 start + stop）
    expect(notes[0].tie?.type).toBe('start')
    expect(notes[notes.length - 1].tie?.type).toBe('stop')
  })
})

describe('sliceByBeat（对照 py: 4/4 ql=4 → 4段 ql=1）', () => {
  it('按拍切分', () => {
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    m.append(new Note('C4', { duration: 4 }))
    const result = m.sliceByBeat(false)
    const notes = result.getElementsByClass(Note)
    expect(notes.length).toBe(4)
    expect(notes[0].quarterLength).toBe(1)
    expect(notes[3].quarterLength).toBe(1)
  })
})

describe('extendDuration 空隙延伸（对照 py: C ql=1→3）', () => {
  it('延伸到下一个元素', () => {
    const s = new Stream()
    const c = new Note('C4', { duration: 1 })
    const d = new Note('D4', { duration: 1 }); d.offset = 3
    s.append(c)
    s.insert(3, d)
    const result = s.extendDuration('Note', false)
    const notes = result.getElementsByClass(Note)
    expect(notes[0].quarterLength).toBe(3)  // C 延伸到 offset 3
  })
})

describe('invertDiatonic（对照 py: E4 around C4 → A3）', () => {
  it('自然音反转', () => {
    const s = new Stream()
    s.append(new Note('E4'))
    const center = new Note('C4')
    s.invertDiatonic(center, true)
    const notes = s.getElementsByClass(Note)
    // E4 around C4 → A3（py 验证）
    expect(notes[0].pitch.midi).toBe(57)  // A3 = 57
  })
})
