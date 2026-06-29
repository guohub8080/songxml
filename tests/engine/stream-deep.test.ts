import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Score, Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { KeySignature } from '@engine/key/KeySignature'
import { makeBeams, makeAccidentals } from '@engine/stream/makeNotation'

/**
 * Stream 核心方法深化测试：
 *
 * flatten offset 归一化（py: Score{Part{M1{C@0,D@1}, M2@2{E@0,F@1}}} → flat: C=0,D=1,E=2,F=3）
 * makeBeams（py: 4×eighth 4/4 → [start,1],[stop,1],[start,1],[stop,1]）
 * makeAccidentals（py: D major F#→display=false, G#→display=true）
 */
describe('flatten offset 归一化（对照 py: C=0,D=1,E=2,F=3）', () => {
  it('嵌套 Stream 的 offset 归一化到全局坐标', () => {
    const score = new Stream()
    const part = new Stream()
    const m1 = new Measure(); m1.number = 1
    const c = new Note('C4', { duration: 1 }); c.offset = 0
    const d = new Note('D4', { duration: 1 }); d.offset = 1
    m1.insert(0, c); m1.insert(1, d); m1.offset = 0
    const m2 = new Measure(); m2.number = 2
    const e = new Note('E4', { duration: 1 }); e.offset = 0
    const f = new Note('F4', { duration: 1 }); f.offset = 1
    m2.insert(0, e); m2.insert(1, f); m2.offset = 2
    part.insert(0, m1); part.insert(2, m2)
    score.append(part)

    const flat = score.flatten()
    const notes = flat.notes
    expect(notes[0].pitch.nameWithOctave).toBe('C4')
    expect(notes[0].offset).toBe(0)
    expect(notes[1].offset).toBe(1)
    expect(notes[2].offset).toBe(2)  // m2.offset(2) + e.offset(0) = 2
    expect(notes[3].offset).toBe(3)  // m2.offset(2) + f.offset(1) = 3
    expect(flat.highestTime).toBe(4)
  })
})

describe('makeBeams 分组算法（对照 py: [start,1],[stop,1],[start,1],[stop,1]）', () => {
  it('4/4 拍下 4 个 eighth 按拍分组', () => {
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    const n1 = new Note('C4', { duration: 0.5 }); n1.offset = 0
    const n2 = new Note('D4', { duration: 0.5 }); n2.offset = 0.5
    const n3 = new Note('E4', { duration: 0.5 }); n3.offset = 1
    const n4 = new Note('F4', { duration: 0.5 }); n4.offset = 1.5
    m.insert(0, n1); m.insert(0.5, n2); m.insert(1, n3); m.insert(1.5, n4)

    makeBeams([m], m.timeSignature!)

    const beams = (n: Note) => (n as unknown as { beams: Array<{ type: string; number: number }> }).beams
    expect(beams(n1).map(b => [b.type, b.number])).toEqual([['start', 1]])
    expect(beams(n2).map(b => [b.type, b.number])).toEqual([['stop', 1]])
    expect(beams(n3).map(b => [b.type, b.number])).toEqual([['start', 1]])
    expect(beams(n4).map(b => [b.type, b.number])).toEqual([['stop', 1]])
  })
})

describe('makeAccidentals 调号规则（对照 py: D major F#→false, G#→true）', () => {
  it('D 大调下 F# 不显示，G# 显示', () => {
    const m = new Measure(); m.number = 1
    m.keySignature = new KeySignature({ fifths: 2 })  // D major
    const f1 = new Note('F#4', { duration: 1 }); f1.offset = 0
    const f2 = new Note('F#4', { duration: 1 }); f2.offset = 1
    const g = new Note('G4', { duration: 1 }); g.offset = 2
    const gs = new Note('G#4', { duration: 1 }); gs.offset = 3
    m.insert(0, f1); m.insert(1, f2); m.insert(2, g); m.insert(3, gs)

    makeAccidentals([m], m.keySignature!)

    // F# 在 D 大调调号内 → 不显示
    expect(f1.pitch.accidental?.displayStatus).toBe(false)
    expect(f2.pitch.accidental?.displayStatus).toBe(false)
    // G 无 accidental
    expect(g.pitch.accidental).toBeUndefined()
    // G# 不在调号内 → 显示
    expect(gs.pitch.accidental?.displayStatus).toBe(true)
  })
})

describe('stripTies 行为验证', () => {
  it('tie stop 的音符合并到前一个', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 1, tie: 'start' })
    const n2 = new Note('C4', { duration: 1, tie: 'stop' })
    s.append(n1); s.append(n2)
    const result = s.stripTies()
    const notes = result.getElementsByClass(Note)
    expect(notes.length).toBe(1)
    expect(notes[0].quarterLength).toBe(2)
  })

  it('start-continue-stop 三连链合并为 1 个音', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 4, tie: 'start' }))
    s.append(new Note('C4', { duration: 4, tie: 'continue' }))
    s.append(new Note('C4', { duration: 2, tie: 'stop' }))
    const result = s.stripTies()
    const notes = result.getElementsByClass(Note)
    expect(notes.length).toBe(1)
    expect(notes[0].quarterLength).toBe(10) // 4+4+2
  })

  it('跨 measure tie chain（Score{Part{M1,M2,M3}}， ql=10）', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    const m1 = new Measure()
    m1.append(new Note('C4', { duration: 4, tie: 'start' }))
    const m2 = new Measure()
    m2.append(new Note('C4', { duration: 4, tie: 'continue' }))
    const m3 = new Measure()
    m3.append(new Note('C4', { duration: 2, tie: 'stop' }))
    p.append(m1); p.append(m2); p.append(m3)
    s.append(p)
    const result = s.stripTies()
    const flat = (result as unknown as { flatten: () => { notes: Note[] } }).flatten()
    expect(flat.notes.length).toBe(1)
    expect(flat.notes[0].quarterLength).toBe(10)
  })

  it('多个独立 tie 链分别合并', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1, tie: 'start' }))
    s.append(new Note('C4', { duration: 1, tie: 'stop' }))
    s.append(new Note('D4', { duration: 1, tie: 'start' }))
    s.append(new Note('D4', { duration: 1, tie: 'stop' }))
    const result = s.stripTies()
    const notes = result.getElementsByClass(Note)
    expect(notes.length).toBe(2)
    expect(notes[0].quarterLength).toBe(2)
    expect(notes[1].quarterLength).toBe(2)
  })

  it('音高不匹配时不合并（matchByPitch=true）', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1, tie: 'start' }))
    s.append(new Note('D4', { duration: 1, tie: 'stop' }))
    const result = s.stripTies()
    const notes = result.getElementsByClass(Note)
    expect(notes.length).toBe(2)
  })
})

describe('augmentOrDimish 行为验证', () => {
  it('倍率 2 → offset 和 duration 都翻倍', () => {
    const s = new Stream()
    const n = new Note('C4', { duration: 1 })
    s.append(n)
    const s2 = s.augmentOrDiminish(2, false)
    const notes = s2.getElementsByClass(Note)
    expect(notes[0].quarterLength).toBe(2)
    expect(notes[0].offset).toBe(0)
  })
})

describe('findGaps 行为验证', () => {
  it('元素间空隙检测', () => {
    const s = new Stream()
    s.insert(0, new Note('C4', { duration: 1 }))
    s.insert(3, new Note('D4', { duration: 1 }))  // offset 3，与 C4 间有 2 拍空隙
    const gaps = s.findGaps()
    expect(gaps.length).toBeGreaterThanOrEqual(1)
    expect(gaps[0][0]).toBe(1)  // 空隙从 offset 1 开始
    expect(gaps[0][2]).toBe(2)  // 空隙 2 拍
  })
})
