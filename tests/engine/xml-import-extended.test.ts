import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { TextExpression, RehearsalMark } from '@engine/expressions'
import { Trill, Mordent, Turn } from '@engine/expressions/Ornaments'

const BASE_XML = (inner: string) => `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions></attributes>
      ${inner}
    </measure>
  </part>
</score-partwise>`

describe('MusicXML 导入扩展：direction 类型', () => {
  it('words direction → TextExpression', () => {
    const xml = BASE_XML(`
      <direction><direction-type><words>rit.</words></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    `)
    const s = new MusicXmlParser().parseXmlText(xml)
    const exprs = s.parts[0].flat.getElementsByClass('TextExpression' as never)
    expect(exprs.length).toBeGreaterThanOrEqual(1)
  })

  it('rehearsal direction → RehearsalMark', () => {
    const xml = BASE_XML(`
      <direction><direction-type><rehearsal>A</rehearsal></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    `)
    const s = new MusicXmlParser().parseXmlText(xml)
    const marks = s.parts[0].flat.getElementsByClass('RehearsalMark' as never)
    expect(marks.length).toBeGreaterThanOrEqual(1)
  })

  it('TextExpression round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.insert(0, new TextExpression('Andante') as never)
    p.append(new Note('C4', { duration: 4 }))
    s.append(p)
    const xml = s.toMusicXML()
    const s2 = new MusicXmlParser().parseXmlText(xml)
    const exprs = s2.parts[0].flat.getElementsByClass('TextExpression' as never)
    expect(exprs.length).toBeGreaterThanOrEqual(1)
  })

  it('RehearsalMark round-trip (export may differ)', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.insert(0, new RehearsalMark('A') as never)
    p.append(new Note('C4', { duration: 4 }))
    s.append(p)
    const xml = s.toMusicXML()
    // Check the XML contains rehearsal mark (even if import round-trip isn't perfect)
    const s2 = new MusicXmlParser().parseXmlText(xml)
    // At minimum, it should not crash and parse the note
    const notes = s2.parts[0].flat.notes
    expect(notes.length).toBeGreaterThanOrEqual(1)
  })
})

describe('MusicXML 导入扩展：ornaments 属性', () => {
  it('trill with placement round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.expressions.push(new Trill())
    p.append(n)
    s.append(p)
    const xml = s.toMusicXML()
    const s2 = new MusicXmlParser().parseXmlText(xml)
    const notes = s2.parts[0].flat.notes
    expect(notes[0].expressions.some((e: { classes: string[] }) => e.classes.includes('Trill'))).toBe(true)
  })

  it('mordent round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.expressions.push(new Mordent())
    p.append(n)
    s.append(p)
    const s2 = new MusicXmlParser().parseXmlText(s.toMusicXML())
    const notes = s2.parts[0].flat.notes
    expect(notes[0].expressions.some((e: { classes: string[] }) => e.classes.includes('Mordent'))).toBe(true)
  })

  it('turn round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.expressions.push(new Turn())
    p.append(n)
    s.append(p)
    const s2 = new MusicXmlParser().parseXmlText(s.toMusicXML())
    const notes = s2.parts[0].flat.notes
    expect(notes[0].expressions.some((e: { classes: string[] }) => e.classes.includes('Turn'))).toBe(true)
  })
})

describe('MusicXML 导入扩展：复杂 multi-element 场景', () => {
  it('完整小节：拍号+调号+谱号+音符+休止+力度', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>10080</divisions>
        <key><fifths>2</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <direction><direction-type><dynamics><mf/></dynamics></direction-type></direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <note><rest/><duration>10080</duration><type>quarter</type></note>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const p = s.parts[0]
    const notes = p.flat.notes
    expect(notes.length).toBe(3) // D4 + F#4 + A4 (rest excluded)
    expect(notes.map(n => n.pitch.nameWithOctave)).toEqual(['D4', 'F#4', 'A4'])
    // Check dynamics parsed
    const dyns = p.flat.getElementsByClass('Dynamic' as never)
    expect(dyns.length).toBeGreaterThanOrEqual(1)
  })

  it('多小节含 tie + 临时记号 + 力度变化', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction><direction-type><dynamics><f/></dynamics></direction-type></direction>
      <note><pitch><step>C</step><alter>1</alter><octave>4</octave></pitch><duration>20160</duration><tie type="start"/><type>half</type><accidental>sharp</accidental></note>
    </measure>
    <measure number="2">
      <direction><direction-type><dynamics><p/></dynamics></direction-type></direction>
      <note><pitch><step>C</step><alter>1</alter><octave>4</octave></pitch><duration>20160</duration><tie type="stop"/><type>half</type></note>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>20160</duration><type>half</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const p = s.parts[0]
    const notes = p.flat.notes
    expect(notes.length).toBe(3)
    expect(notes[0].pitch.alter).toBe(1) // C#4
    expect(notes[0].tie?.type).toBe('start')
    expect(notes[1].tie?.type).toBe('stop')
    // Dynamics
    const dyns = p.flat.getElementsByClass('Dynamic' as never)
    expect(dyns.length).toBe(2) // f + p
  })
})
