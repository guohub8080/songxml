import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Measure } from '@engine/stream/measure'

/**
 * Stream 变换方法（通过 transform_ref.json 参考值验证）。
 */

describe('Stream 变换方法', () => {
  it('transpose(5): C4,E4,G4 → F4,A4,C5', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('E4', { duration: 1 }))
    s.append(new Note('G4', { duration: 1 }))
    const s2 = s.transpose(5)
    expect(s2.pitches.map(p => p.nameWithOctave)).toEqual(['F4', 'A4', 'C5'])
  })

  it('augmentOrDiminish(2): ql=2 → ql=4', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 2 }))
    const s2 = s.augmentOrDiminish(2)
    expect(s2.notes.map(n => n.quarterLength)).toEqual([4])
  })

  it('augmentOrDiminish(0.5): ql=2 → ql=1', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 2 }))
    const s2 = s.augmentOrDiminish(0.5)
    expect(s2.notes.map(n => n.quarterLength)).toEqual([1])
  })

  it('scaleDurations(3): ql=1 → ql=3', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    const s2 = s.scaleDurations(3)
    expect(s2.notes.map(n => n.quarterLength)).toEqual([3])
  })

  it('scaleOffsets(2): offsets 0,1,2 → 0,2,4', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(1, new Note('D4'))
    s.insert(2, new Note('E4'))
    const s2 = s.scaleOffsets(2)
    expect(s2.notes.map(n => n.offset)).toEqual([0, 2, 4])
  })

  it('splitAtQuarterLength(1.5): ql=4 → left(1.5,tie=start) + right(2.5,tie=stop)', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 4 }))
    const { left, right } = s.splitAtQuarterLength(1.5)
    expect(left.notes[0].quarterLength).toBe(1.5)
    expect(left.notes[0].tie?.type).toBe('start')
    expect(right.notes[0].quarterLength).toBe(2.5)
    expect(right.notes[0].tie?.type).toBe('stop')
  })

  it('stripTies: C4(start)+C4(stop) → C4(ql=2, no tie)', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1, tie: 'start' }))
    s.append(new Note('C4', { duration: 1, tie: 'stop' }))
    const s2 = s.stripTies()
    expect(s2.notes.length).toBe(1)
    expect(s2.notes[0].quarterLength).toBe(2)
    expect(s2.notes[0].tie).toBeUndefined()
  })

  it('repeatAppend(C4, 3): 3 notes', () => {
    const s = new Stream()
    s.repeatAppend(new Note('C4'), 3)
    expect(s.notes.length).toBe(3)
    expect(s.notes.map(n => n.pitch.nameWithOctave)).toEqual(['C4', 'C4', 'C4'])
  })

  it('flatten: Measure(C4,D4) → C4,D4', () => {
    const s = new Stream()
    const m = new Measure()
    m.append(new Note('C4'))
    m.append(new Note('D4'))
    s.append(m)
    const s2 = s.flatten()
    expect(s2.notes.map(n => n.pitch.nameWithOctave)).toEqual(['C4', 'D4'])
  })

  it('quantize([4]): offsets 0,0.33,0.66 → 0,0.25,0.75', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 0.33 }))
    s.append(new Note('D4', { duration: 0.33 }))
    s.append(new Note('E4', { duration: 0.34 }))
    const s2 = s.quantize({ divisors: [4] })
    expect(s2.notes.map(n => [n.offset, n.quarterLength])).toEqual([
      [0, 0.25], [0.25, 0.25], [0.75, 0.25]
    ])
  })
})
