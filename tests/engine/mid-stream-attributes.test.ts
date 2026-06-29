import { describe, it, expect } from 'vitest'
import { Score, Part, Note, TrebleClef, KeySignature, TimeSignature } from '../../src/engine/index'

describe('中途换拍号/调号', () => {
  it('中途换拍号：第二小节出现新的 <time>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    // 第1小节：4 个四分
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('D4', { duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    p.append(new Note('F4', { duration: 1 }))
    // 中途换 3/4
    p.append(new TimeSignature({ beats: 3, beatType: 4 }))
    // 第2小节：3 个四分（3/4）
    p.append(new Note('G4', { duration: 1 }))
    p.append(new Note('A4', { duration: 1 }))
    p.append(new Note('B4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    // 第1小节是 4/4
    expect(xml).toContain('<beats>4</beats><beat-type>4</beat-type>')
    // 第2小节出现 3/4
    expect(xml).toContain('<beats>3</beats><beat-type>4</beat-type>')
    // measure 2 应有 time（attributes）
    expect((xml.match(/<measure implicit="no" number="2">/) || []).length).toBe(1)
  })

  it('中途换调号：第二小节出现新的 <key>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new KeySignature({ fifths: 0 }))
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    // 第1小节
    for (const n of ['C4', 'D4', 'E4', 'F4']) p.append(new Note(n, { duration: 1 }))
    // 中途换 3 个升号
    p.append(new KeySignature({ fifths: 3 }))
    // 第2小节
    for (const n of ['G4', 'A4', 'B4', 'C5']) p.append(new Note(n, { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    // 第1小节 fifths=0
    expect(xml).toContain('<fifths>0</fifths>')
    // 第2小节出现 fifths=3
    expect(xml).toContain('<fifths>3</fifths>')
  })
})
