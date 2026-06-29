import { describe, it, expect } from 'vitest'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'
import { Score, Part, Note, Chord, TimeSignature } from '@engine/index'

/**
 * 深化 toMusicXml: Chord 展平 + Note 的 stem/notehead 导出
 * 对齐参考实现 toMusicXml.py chordToXml / noteToXml。
 */
describe('toMusicXml 深化: Chord 展平', () => {
  it('Chord 展平为多个 <note>，仅首音无 <chord/>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Chord(['C4', 'E4', 'G4'], { duration: 1 }))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()

    // 四个 <note>（3 个 chord 音 + 1 个补全休止符，用户明确要求的自动补全功能）
    // 补全休止符带 print-object 属性，所以匹配 <note（含属性）
    expect((xml.match(/<note[\s>]/g) || []).length).toBe(4)
    // 只有后两个 chord 音带 <chord/>
    expect((xml.match(/<chord\s*\/>/g) || []).length).toBe(2)
    // 首音 C4 在 E4/G4 之前
    const idxC = xml.indexOf('<step>C</step>')
    const idxE = xml.indexOf('<step>E</step>')
    const idxG = xml.indexOf('<step>G</step>')
    expect(idxC).toBeGreaterThan(-1)
    expect(idxC).toBeLessThan(idxE)
    expect(idxE).toBeLessThan(idxG)
  })

  it('Chord 内的 duration 在每个音上输出，且 <chord/> 在非首音', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Chord(['C4', 'G4'], { duration: 4 }))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()

    // 两个 <note>，且每个都有 duration（MusicXML 要求）
    expect((xml.match(/<note>/g) || []).length).toBe(2)
    expect((xml.match(/<duration>/g) || []).length).toBe(2)
    // <chord/> 只出现一次（第二个音）
    expect((xml.match(/<chord\s*\/>/g) || []).length).toBe(1)
  })
})

describe('toMusicXml 深化: Note stem / notehead', () => {
  it('默认 stemDirection=unspecified 不输出 <stem>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).not.toContain('<stem>')
  })

  it('stemDirection=up 输出 <stem>up</stem>', () => {
    const n = new Note('C4', { duration: 1 })
    n.stemDirection = 'up'
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(n)
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).toContain('<stem>up</stem>')
  })

  it('stemDirection=noStem 输出 <stem>none</stem>', () => {
    const n = new Note('C4', { duration: 1 })
    n.stemDirection = 'noStem'
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(n)
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).toContain('<stem>none</stem>')
  })

  it('notehead=diamond 输出 <notehead parentheses="no">diamond</notehead>', () => {
    const n = new Note('C4', { duration: 1 })
    n.notehead = 'diamond'
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(n)
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).toContain('<notehead parentheses="no">diamond</notehead>')
  })

  it('默认 notehead=normal 不输出 <notehead>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).not.toContain('<notehead>')
  })
})
