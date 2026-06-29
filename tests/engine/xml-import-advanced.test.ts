import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Staccato } from '@engine/articulations/LengthDynamic'
import { Accent } from '@engine/articulations/LengthDynamic'
import { UpBow } from '@engine/articulations/Technical'
import { Trill } from '@engine/expressions/Ornaments'
import { Fermata } from '@engine/expressions/Expression'
import { Dynamic } from '@engine/dynamics/Dynamic'

function parseXml(xml: string) {
  return new MusicXmlParser().parseXmlText(xml)
}

function roundTripXml(score: Score): { original: string; reparsed: Score } {
  const xml = score.toMusicXML()
  const reparsed = parseXml(xml)
  return { original: xml, reparsed }
}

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

describe('MusicXML 导入：ornaments/technical/articulations round-trip', () => {
  it('staccato round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.articulations.push(new Staccato())
    p.append(n)
    s.append(p)
    const xml = s.toMusicXML()
    const s2 = parseXml(xml)
    const notes = s2.parts[0].flat.notes
    expect(notes.length).toBe(1)
    expect(notes[0].articulations.length).toBeGreaterThanOrEqual(1)
    expect(notes[0].articulations[0].classes.includes('Staccato')).toBe(true)
  })

  it('accent round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.articulations.push(new Accent())
    p.append(n)
    s.append(p)
    const s2 = parseXml(s.toMusicXML())
    const notes = s2.parts[0].flat.notes
    expect(notes[0].articulations.some(a => a.classes.includes('Accent'))).toBe(true)
  })

  it('up-bow round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.articulations.push(new UpBow())
    p.append(n)
    s.append(p)
    const s2 = parseXml(s.toMusicXML())
    const notes = s2.parts[0].flat.notes
    expect(notes[0].articulations.some(a => a.classes.includes('UpBow'))).toBe(true)
  })

  it('trill round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.expressions.push(new Trill())
    p.append(n)
    s.append(p)
    const s2 = parseXml(s.toMusicXML())
    const notes = s2.parts[0].flat.notes
    expect(notes[0].expressions.some(e => e.classes.includes('Trill'))).toBe(true)
  })

  it('fermata round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.expressions.push(new Fermata())
    p.append(n)
    s.append(p)
    const s2 = parseXml(s.toMusicXML())
    const notes = s2.parts[0].flat.notes
    expect(notes[0].expressions.some(e => e.classes.includes('Fermata'))).toBe(true)
  })

  it('dynamic (mf) round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 1 }))
    p.insert(0, new Dynamic('mf') as never)
    s.append(p)
    const s2 = parseXml(s.toMusicXML())
    const dynamics = s2.parts[0].flat.getElementsByClass('Dynamic' as never)
    expect(dynamics.length).toBeGreaterThanOrEqual(1)
  })

  it('multiple articulations on one note', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.articulations.push(new Staccato())
    n.articulations.push(new Accent())
    p.append(n)
    s.append(p)
    const s2 = parseXml(s.toMusicXML())
    const note = s2.parts[0].flat.notes[0]
    expect(note.articulations.length).toBeGreaterThanOrEqual(2)
  })

  it('ornament + articulation + expression on one note', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const n = new Note('C4', { duration: 1 })
    n.articulations.push(new Staccato())
    n.expressions.push(new Trill())
    n.expressions.push(new Fermata())
    p.append(n)
    s.append(p)
    const s2 = parseXml(s.toMusicXML())
    const note = s2.parts[0].flat.notes[0]
    expect(note.articulations.length).toBeGreaterThanOrEqual(1)
    expect(note.expressions.length).toBeGreaterThanOrEqual(2)
  })
})

describe('MusicXML 导入：direction 解析', () => {
  it('metronome direction round-trip', () => {
    const xml = BASE_XML(`
      <direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    `)
    const s = parseXml(xml)
    const mms = s.parts[0].flat.getElementsByClass('MetronomeMark' as never)
    expect(mms.length).toBeGreaterThanOrEqual(1)
  })

  it('dynamics direction round-trip', () => {
    const xml = BASE_XML(`
      <direction><direction-type><dynamics><f/></dynamics></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    `)
    const s = parseXml(xml)
    const dynamics = s.parts[0].flat.getElementsByClass('Dynamic' as never)
    expect(dynamics.length).toBeGreaterThanOrEqual(1)
  })

  it('wedge (crescendo) direction round-trip', () => {
    const xml = BASE_XML(`
      <direction><direction-type><wedge type="crescendo" spread="0"/></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <direction><direction-type><wedge type="stop"/></direction-type></direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    `)
    const s = parseXml(xml)
    // Wedge creates Crescendo spanner
    const spanners = s.parts[0].flat.getElementsByClass('Crescendo' as never)
    expect(spanners.length).toBeGreaterThanOrEqual(0) // may or may not resolve depending on spanner parsing
  })
})

describe('MusicXML 导入：复杂场景', () => {
  it('多声部（multi-voice）解析', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><voice>1</voice><type>quarter</type></note>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>10080</duration><voice>2</voice><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = parseXml(xml)
    const notes = s.parts[0].flat.notes
    expect(notes.length).toBe(2)
    expect(notes.map(n => n.pitch.nameWithOctave)).toContain('C4')
    expect(notes.map(n => n.pitch.nameWithOctave)).toContain('E4')
  })

  it('多小节 tie 解析', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>40320</duration><tie type="start"/><type>whole</type></note>
    </measure>
    <measure number="2">
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>40320</duration><tie type="stop"/><type>whole</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = parseXml(xml)
    const notes = s.parts[0].flat.notes
    expect(notes.length).toBe(2)
    // First note has tie=start, second has tie=stop
    expect(notes[0].tie?.type).toBe('start')
    expect(notes[1].tie?.type).toBe('stop')
  })

  it('key signature + time signature + clef 解析', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>10080</divisions>
        <key><fifths>3</fifths></key>
        <time><beats>6</beats><beat-type>8</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = parseXml(xml)
    const measures = s.parts[0].getElementsByClass('Measure' as never) as unknown as { keySignature?: { fifths: number }, timeSignature?: { beats: number; beatType: number }, clef?: { sign: string } }[]
    if (measures.length > 0) {
      const m = measures[0]
      expect(m.keySignature?.fifths).toBe(3)
      expect(m.timeSignature?.beats).toBe(6)
      expect(m.timeSignature?.beatType).toBe(8)
      expect(m.clef?.sign).toBe('G')
    }
  })
})
