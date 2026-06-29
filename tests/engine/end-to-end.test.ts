import { describe, it, expect } from 'vitest'
import {
  Score, Part, Note, Rest, Chord,
  Clef, TrebleClef, KeySignature, Key, TimeSignature, MetronomeMark,
} from '../../src/engine/index'

describe('端到端：score.toMusicXML() 产出完整 MusicXML', () => {
  it('用户示例：单声部 + 调号 + 谱号 + 拍号 + 速度', () => {
    const score = new Score()
    const part = new Part({ id: 'P1' })

    part.append(new TrebleClef())
    part.append(new KeySignature({ fifths: 2 }))
    part.append(new TimeSignature({ beats: 4, beatType: 4 }))
    part.append(new MetronomeMark({ number: 120 }))

    // 4 个四分音符 → 正好 1 小节
    part.append(new Note('C4', { duration: 1 }))
    part.append(new Note('D4', { duration: 1 }))
    part.append(new Note('E4', { duration: 1 }))
    part.append(new Note('F4', { duration: 1 }))

    score.append(part)
    const xml = score.toMusicXML()

    // 文档结构
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
    expect(xml).toContain('<score-partwise version="4.0">')
    expect(xml).toContain('</score-partwise>')
    // part-list
    expect(xml).toContain('<part-list>')
    expect(xml).toContain('<score-part id="P1">')
    expect(xml).toContain('<part-name />')
    // attributes（divisions/key/time/clef）
    expect(xml).toContain('<divisions>10080</divisions>')
    expect(xml).toContain('<key><fifths>2</fifths></key>')
    expect(xml).toContain('<time><beats>4</beats><beat-type>4</beat-type></time>')
    expect(xml).toContain('<clef><sign>G</sign><line>2</line></clef>')
    // 速度
    expect(xml).toContain('<sound tempo="120" />')
    // 4 个 note
    expect((xml.match(/<note>/g) || []).length).toBe(4)
    // final barline
    expect(xml).toContain('<bar-style>light-heavy</bar-style>')
  })

  it('自动切分：6 个四分音符 → 2 小节（4/4）', () => {
    const score = new Score()
    const part = new Part({ id: 'P1' })
    part.append(new TimeSignature({ beats: 4, beatType: 4 }))
    for (let i = 0; i < 6; i++) {
      part.append(new Note('C4', { duration: 1 }))
    }
    score.append(part)
    const xml = score.toMusicXML()

    expect((xml.match(/<measure implicit="no" number="1">/g) || []).length).toBe(1)
    expect((xml.match(/<measure implicit="no" number="2">/g) || []).length).toBe(1)
  })

  it('跨小节切分：一个二分音符跨 4/4 边界 → tie', () => {
    const score = new Score()
    const part = new Part({ id: 'P1' })
    part.append(new TimeSignature({ beats: 4, beatType: 4 }))
    // 3 个四分 = 3ql，再一个二分(2ql) 会跨到第二小节
    part.append(new Note('C4', { duration: 1 }))
    part.append(new Note('D4', { duration: 1 }))
    part.append(new Note('E4', { duration: 1 }))
    part.append(new Note('F4', { duration: 2 })) // 跨界
    score.append(part)
    const xml = score.toMusicXML()

    // 应该有 tie（start 在第一小节末，stop 在第二小节头）
    expect(xml).toContain('<tie type="start" />')
    expect(xml).toContain('<tie type="stop" />')
  })

  it('尾部不足一小节自动补休止（用户明确要求的功能）', () => {
    const score = new Score()
    const part = new Part({ id: 'P1' })
    part.append(new TimeSignature({ beats: 4, beatType: 4 }))
    part.append(new Note('C4', { duration: 1 })) // 只 1/4，差 3
    score.append(part)
    const xml = score.toMusicXML()

    // 用户明确要求：未填满的小节自动补休止到拍号容量
    expect((xml.match(/<note[^>]*><rest/g) || []).length).toBeGreaterThan(0)
  })

  it('附点音符', () => {
    const score = new Score()
    const part = new Part({ id: 'P1' })
    part.append(new TimeSignature({ beats: 4, beatType: 4 }))
    part.append(new Note('C4', { duration: 1.5 }))
    score.append(part)
    const xml = score.toMusicXML()
    expect(xml).toContain('<type>quarter</type><dot />')
  })

  it('和弦', () => {
    const score = new Score()
    const part = new Part({ id: 'P1' })
    part.append(new TimeSignature({ beats: 4, beatType: 4 }))
    part.append(new Chord(['C4', 'E4', 'G4'], { duration: 1 }))
    score.append(part)
    const xml = score.toMusicXML()
    expect((xml.match(/<chord \/>/g) || []).length).toBe(2)
  })

  it('Key(tonic,mode) 自动算 fifths', () => {
    const score = new Score()
    const part = new Part({ id: 'P1' })
    part.append(new Key({ tonic: 'A', mode: 'minor' }))
    part.append(new Note('A4', { duration: 1 }))
    score.append(part)
    const xml = score.toMusicXML()
    expect(xml).toContain('<fifths>0</fifths><mode>minor</mode>')
  })

  it('三连音', () => {
    const score = new Score()
    const part = new Part({ id: 'P1' })
    part.append(new TimeSignature({ beats: 4, beatType: 4 }))
    // 一组三连八分（3个，共 ql=1）+ 3个四分 = 4ql
    part.append(new Note('C4', { duration: [1, 3] }))
    part.append(new Note('D4', { duration: [1, 3] }))
    part.append(new Note('E4', { duration: [1, 3] }))
    part.append(new Note('F4', { duration: 1 }))
    part.append(new Note('G4', { duration: 1 }))
    part.append(new Note('A4', { duration: 1 }))
    score.append(part)
    const xml = score.toMusicXML()
    expect((xml.match(/<time-modification>/g) || []).length).toBe(3)
    expect(xml).toContain('<actual-notes>3</actual-notes><normal-notes>2</normal-notes>')
  })

  it('歌词', () => {
    const score = new Score()
    const part = new Part({ id: 'P1' })
    part.append(new TimeSignature({ beats: 4, beatType: 4 }))
    part.append(new Note('C4', { duration: 1, lyric: '你' }))
    part.append(new Note('D4', { duration: 1, lyric: { text: '好', syllabic: 'end' } }))
    part.append(new Note('E4', { duration: 1 }))
    part.append(new Note('F4', { duration: 1 }))
    score.append(part)
    const xml = score.toMusicXML()
    expect(xml).toContain('<text>你</text>')
    expect(xml).toContain('<text>好</text>')
  })
})
