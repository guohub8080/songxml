import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { KeySignature } from '@engine/key/KeySignature'

/**
 * makeNotation/makeBeams/makeAccidentals Stream 方法验证。
 * 对照参考实现。
 */
describe('Stream.makeNotation（全局注册后真正工作）', () => {
  it('4/4 8×eighth → 1 measure', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 4, beatType: 4 }))
    for (let i = 0; i < 8; i++) {
      s.append(new Note('C4', { duration: 0.5 }))
    }
    const result = s.makeNotation()
    const measures = result.getElementsByClass(Measure)
    expect(measures.length).toBe(1)
    // 8 个 eighth 都在 measure 里
    const notes = measures[0].getElementsByClass(Note)
    expect(notes.length).toBe(8)
  })
})

describe('Stream.makeBeams（已有 measure 时真正工作）', () => {
  it('为 measure 内 eighth 设置 beam', () => {
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    for (let i = 0; i < 4; i++) {
      m.insert(i * 0.5, new Note('C4', { duration: 0.5 }))
    }
    const s = new Stream()
    s.append(m)
    s.makeBeams(true)
    const beams = (m.getElementsByClass(Note)[0] as unknown as { beams: unknown[] }).beams
    expect(beams.length).toBeGreaterThan(0)
  })
})

describe('Stream.makeAccidentals（已有 measure 时真正工作）', () => {
  it('D 大调下 F# 不显示', () => {
    const m = new Measure(); m.number = 1
    m.keySignature = new KeySignature({ fifths: 2 })
    m.insert(0, new Note('F#4'))
    m.insert(1, new Note('G#4'))
    const s = new Stream()
    s.append(m)
    s.makeAccidentals(true)
    const notes = m.getElementsByClass(Note)
    expect(notes[0].pitch.accidental?.displayStatus).toBe(false)  // F# 在调号内
    expect(notes[1].pitch.accidental?.displayStatus).toBe(true)   // G# 不在调号内
  })
})
