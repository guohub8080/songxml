import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { Note } from '@engine/note/Note'

const XML_WITH_NOTATIONS = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1">
    <attributes><divisions>10080</divisions>
      <time><beats>4</beats><beat-type>4</beat-type></time>
      <clef><sign>G</sign></clef>
    </attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch>
      <duration>10080</duration><type>quarter</type>
      <notations>
        <articulations><staccato/></articulations>
      </notations>
    </note>
    <note><pitch><step>D</step><octave>4</octave></pitch>
      <duration>10080</duration><type>quarter</type>
      <notations>
        <articulations><accent/></articulations>
        <technical><up-bow/></technical>
      </notations>
    </note>
    <note><pitch><step>E</step><octave>4</octave></pitch>
      <duration>10080</duration><type>quarter</type>
      <notations>
        <ornaments><trill-mark/></ornaments>
      </notations>
    </note>
    <note><pitch><step>F</step><octave>4</octave></pitch>
      <duration>10080</duration><type>quarter</type>
      <notations>
        <fermata type="inverted"/>
      </notations>
    </note>
  </measure></part>
</score-partwise>`

describe('xmlToM21 notations 解析深化', () => {
  it('解析 staccato', () => {
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(XML_WITH_NOTATIONS)
    const notes = score.parts[0].flat.getElementsByClass(Note)
    expect(notes[0].articulations.length).toBe(1)
    expect(notes[0].articulations[0].classes).toContain('Staccato')
  })

  it('解析 accent + up-bow', () => {
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(XML_WITH_NOTATIONS)
    const notes = score.parts[0].flat.getElementsByClass(Note)
    expect(notes[1].articulations.length).toBe(2)
    expect(notes[1].articulations.some(a => a.classes.includes('Accent'))).toBe(true)
    expect(notes[1].articulations.some(a => a.classes.includes('UpBow'))).toBe(true)
  })

  it('解析 trill (ornament)', () => {
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(XML_WITH_NOTATIONS)
    const notes = score.parts[0].flat.getElementsByClass(Note)
    expect(notes[2].expressions.length).toBe(1)
    expect(notes[2].expressions[0].classes).toContain('Trill')
  })

  it('解析 fermata', () => {
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(XML_WITH_NOTATIONS)
    const notes = score.parts[0].flat.getElementsByClass(Note)
    expect(notes[3].expressions.length).toBe(1)
    expect(notes[3].expressions[0].classes).toContain('Fermata')
  })

  it('解析 tied', () => {
    const xml = `<?xml version="1.0"?>
      <score-partwise version="4.0">
        <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
        <part id="P1"><measure number="1">
          <attributes><divisions>10080</divisions>
            <time><beats>4</beats><beat-type>4</beat-type></time>
            <clef><sign>G</sign></clef>
          </attributes>
          <note><pitch><step>C</step><octave>4</octave></pitch>
            <duration>10080</duration><type>quarter</type>
            <tie type="start"/>
            <notations><tied type="start"/></notations>
          </note>
        </measure></part>
      </score-partwise>`
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(xml)
    const notes = score.parts[0].flat.getElementsByClass(Note)
    expect(notes[0].tie).toBeDefined()
    expect(notes[0].tie!.type).toBe('start')
  })
})
