import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Beam } from '@engine/beam/Beam'

const BASE = (inner: string) => `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions></attributes>
      ${inner}
    </measure>
  </part>
</score-partwise>`

describe('MusicXML 导入：beam/notehead/grace/stem/voice', () => {
  it('beam 解析', () => {
    const xml = BASE(`
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>5040</duration><type>eighth</type><beam number="1">begin</beam></note>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>5040</duration><type>eighth</type><beam number="1">end</beam></note>
    `)
    const s = new MusicXmlParser().parseXmlText(xml)
    const notes = s.parts[0].flat.notes
    expect(notes.length).toBe(2)
    // First note should have beam start
    expect(notes[0].beams.length).toBeGreaterThanOrEqual(1)
  })

  it('notehead 解析', () => {
    const xml = BASE(`
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type><notehead>x</notehead></note>
    `)
    const s = new MusicXmlParser().parseXmlText(xml)
    const note = s.parts[0].flat.notes[0] as unknown as { notehead: string }
    expect(note.notehead).toBe('x')
  })

  it('grace note 解析', () => {
    const xml = BASE(`
      <note><grace/><pitch><step>C</step><octave>4</octave></pitch><type>eighth</type></note>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    `)
    const s = new MusicXmlParser().parseXmlText(xml)
    const notes = s.parts[0].flat.notes
    expect(notes.length).toBe(2)
    // Grace note should have quarterLength=0
    expect(notes[0].quarterLength).toBe(0)
  })

  it('stem direction 解析', () => {
    const xml = BASE(`
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type><stem>up</stem></note>
    `)
    const s = new MusicXmlParser().parseXmlText(xml)
    const note = s.parts[0].flat.notes[0] as unknown as { stemDirection: string }
    expect(note.stemDirection).toBe('up')
  })

  it('voice 解析', () => {
    const xml = BASE(`
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><voice>2</voice><type>quarter</type></note>
    `)
    const s = new MusicXmlParser().parseXmlText(xml)
    const note = s.parts[0].flat.notes[0]
    expect(note.voice).toBe(2)
  })

  it('round-trip: beam export → import', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n1 = new Note('C4', { duration: 0.5 })
    const n2 = new Note('D4', { duration: 0.5 })
    n1.beams.push(new Beam('start', undefined, 1))
    n2.beams.push(new Beam('stop', undefined, 1))
    p.append(n1); p.append(n2)
    p.append(new Note('E4', { duration: 1 }))
    p.append(new Note('F4', { duration: 2 }))
    s.append(p)
    const s2 = new MusicXmlParser().parseXmlText(s.toMusicXML())
    const notes = s2.parts[0].flat.notes
    // First note should have beam start
    expect(notes[0].beams.length).toBeGreaterThanOrEqual(1)
  })
})
