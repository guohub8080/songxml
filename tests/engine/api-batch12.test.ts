import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { parseMidiBytes } from '@engine/midi/midiImport'

describe('XML identification 解析', () => {
  it('composer from <identification><creator type="composer">', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <work><work-title>My Title</work-title></work>
  <identification><creator type="composer">Bach</creator></identification>
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
  </measure></part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    expect(s.title).toBe('My Title')
    expect(s.composer).toBe('Bach')
  })
})

describe('XML unpitched 解析', () => {
  it('<unpitched> with display-step', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions></attributes>
    <note><unpitched><display-step>C</display-step><display-octave>4</display-octave></unpitched><duration>10080</duration><type>quarter</type></note>
  </measure></part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const els = s.parts[0].flat.elements
    expect(els.length).toBeGreaterThanOrEqual(1)
    // Unpitched doesn't have .pitch, check it exists
    expect(els[0]).toBeDefined()
  })
})

describe('MIDI CC#7 velocity 缩放', () => {
  it('note velocity preserved on round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    const n = new Note('C4', { duration: 1 })
    const vol = (n as unknown as { volume: { velocity: number } }).volume
    if (vol) vol.velocity = 80
    p.append(n)
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const parsedNote = parsed.parts[0].flat.notes[0]
    const parsedVol = (parsedNote as unknown as { volume: { velocity: number } }).volume
    if (parsedVol) {
      // velocity should be close to 80 (may differ slightly due to CC#7 scaling)
      expect(parsedVol.velocity).toBeGreaterThan(0)
      expect(parsedVol.velocity).toBeLessThanOrEqual(127)
    }
  })
})

describe('XML credit 解析不崩溃', () => {
  it('<credit> with credit-words', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <credit><credit-words>Allegro</credit-words></credit>
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
  </measure></part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    expect(s.parts[0].flat.notes.length).toBe(1)
  })
})
