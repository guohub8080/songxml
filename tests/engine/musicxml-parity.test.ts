import { describe, it, expect } from 'vitest'
import { Score, Part, Note, Chord, TrebleClef, BassClef, KeySignature, TimeSignature, Dynamic, MetronomeMark, Rest } from '@engine/index'
import { Unpitched } from '@engine/note/Unpitched'
import { ChordSymbol } from '@engine/harmony/ChordSymbol'
import { Fermata } from '@engine/expressions'

/**
 * XML 生成对照测试（对照参考输出结构）：
 *
 * 1. score-partwise 结构：work/identification/defaults/part-list/part/measure
 * 2. measure 内容：attributes(divisions/key/time/clef) + direction + note + barline
 * 3. Note XML：pitch/duration/voice/type (+accidental/stem/notehead)
 * 4. Chord XML：多 <note> 带 <chord/>
 * 5. Rest XML：<rest/>
 * 6. Dynamic XML：<direction><dynamics>
 * 7. MetronomeMark XML：<direction><metronome>
 * 8. Fermata XML：<notations><fermata>
 * 9. ChordSymbol XML：<harmony>
 * 10. Unpitched XML：<unpitched>
 */
describe('XML: score-partwise 根结构', () => {
  it('含 identification + defaults + part-list', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<score-partwise')
    expect(xml).toContain('<identification>')
    expect(xml).toContain('<defaults>')
    expect(xml).toContain('<part-list>')
    expect(xml).toContain('</score-partwise>')
  })
})

describe('XML: measure 结构', () => {
  it('attributes 含 divisions/key/time/clef', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new KeySignature({ fifths: 2 }))
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<divisions>10080</divisions>')
    expect(xml).toContain('<key><fifths>2</fifths></key>')
    expect(xml).toContain('<time>')
    expect(xml).toContain('<clef>')
  })
})

describe('XML: Note', () => {
  it('pitch + duration + type', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<step>C</step><octave>4</octave>')
    expect(xml).toContain('<duration>10080</duration>')
    expect(xml).toContain('<type>quarter</type>')
  })
  it('accidental（#4 → alter=1）', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C#4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<alter>1</alter>')
  })
  it('stem（stemDirection=up）', () => {
    const n = new Note('C4', { duration: 1 })
    n.stemDirection = 'up'
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(n)
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<stem>up</stem>')
  })
})

describe('XML: Chord', () => {
  it('多 <note> 带 <chord/>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Chord(['C4', 'E4', 'G4'], { duration: 4 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect((xml.match(/<note>/g) || []).length).toBe(3)
    expect((xml.match(/<chord\s*\/>/g) || []).length).toBe(2)
  })
})

describe('XML: Rest', () => {
  it('<rest/>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Rest({ duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<rest')
  })
})

describe('XML: Dynamic', () => {
  it('<direction><dynamics><f/>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Dynamic('f'))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<direction')
    expect(xml).toContain('default-x="-36"')
    expect(xml).toContain('<sound dynamics=')
  })
})

describe('XML: MetronomeMark', () => {
  it('<direction><metronome>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new MetronomeMark({ number: 120 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('metronome parentheses="no"')
    expect(xml).toContain('<per-minute>')
    expect(xml).toContain('<sound tempo=')
  })
})

describe('XML: Fermata', () => {
  it('notations 内 <fermata>', () => {
    const n = new Note('C4', { duration: 1 })
    n.expressions.push(new Fermata())
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(n)
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<fermata')
  })
})

describe('XML: ChordSymbol', () => {
  it('<harmony><root><root-step>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.insert(0, new ChordSymbol('C') as never)
    p.append(new Note('C4', { duration: 2 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<harmony>')
    expect(xml).toContain('<root-step>C</root-step>')
    expect(xml).toContain('major')
  })
})

describe('XML: Unpitched', () => {
  it('<unpitched><display-step>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Unpitched('C', { duration: 1 }) as never)
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<unpitched>')
    expect(xml).toContain('<display-step>')
  })
})

describe('XML: barline', () => {
  it('final barline 在最后小节', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 4 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<bar-style>light-heavy</bar-style>')
  })
})
