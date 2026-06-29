import { describe, it, expect } from 'vitest'
import { fillMeasureGaps, makeBeams, makeAccidentals } from '@engine/stream/makeNotation'
import { Measure } from '@engine/stream/measure'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { KeySignature } from '@engine/key/KeySignature'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'

describe('fillMeasureGaps（中间休止填充）', () => {
  it('填充音符间的空隙', () => {
    const m = new Measure()
    m.number = 1
    const n1 = new Note('C4', { duration: 1 })
    const n2 = new Note('D4', { duration: 1 })
    m.insert(0, n1)
    m.insert(3, n2)  // offset 3，与 n1 之间有 2 拍空隙
    const ts = new TimeSignature({ beats: 4, beatType: 4 })
    fillMeasureGaps([m], ts)
    // 应插入一个 offset 1 时长 2 的休止
    const rests = m.getElementsByClass(Rest)
    expect(rests.length).toBe(1)
    expect(rests[0].offset).toBe(1)
  })
  it('无空隙不插入', () => {
    const m = new Measure()
    m.number = 1
    m.insert(0, new Note('C4', { duration: 1 }))
    m.insert(1, new Note('D4', { duration: 1 }))
    const ts = new TimeSignature({ beats: 4, beatType: 4 })
    fillMeasureGaps([m], ts)
    expect(m.getElementsByClass(Rest).length).toBe(0)
  })
})

describe('makeBeams（连杠）', () => {
  it('连续 eighth 设置 beam', () => {
    const m = new Measure()
    m.number = 1
    // 4 个 eighth（0, 0.5, 1.0, 1.5），应在第 0-1 拍和第 2-3 拍各分一组
    for (let i = 0; i < 4; i++) {
      m.insert(i * 0.5, new Note('C4', { duration: 0.5 }))
    }
    const ts = new TimeSignature({ beats: 4, beatType: 4 })
    makeBeams([m], ts)
    const notes = m.getElementsByClass(Note)
    // 第一个音符应有 beam（start）
    const beams = notes[0].beams
    expect(beams.length).toBeGreaterThan(0)
  })
})

describe('makeAccidentals（临时记号显示）', () => {
  it('C# 在 C 大调首次显示', () => {
    const m = new Measure()
    m.number = 1
    const n = new Note('C#4')
    m.insert(0, n)
    const keyC = new KeySignature({ fifths: 0 })  // C 大调
    makeAccidentals([m], keyC)
    expect(n.pitch.accidental?.displayStatus).toBe(true)
  })
  it('C# 在 D 大调不额外显示（调号已含）', () => {
    const m = new Measure()
    m.number = 1
    const n = new Note('C#4')
    m.insert(0, n)
    const keyD = new KeySignature({ fifths: 2 })  // D 大调（含 C#）
    makeAccidentals([m], keyD)
    expect(n.pitch.accidental?.displayStatus).toBe(false)
  })
})
