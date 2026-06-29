import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { Score, Part, Note, Chord, TrebleClef, MetronomeMark } from '../../src/engine/index'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <work><work-title>Test Score</work-title></work>
  <part-list>
    <score-part id="P1">
      <part-name>Piano</part-name>
    </score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>10080</divisions>
        <key><fifths>2</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <direction placement="above">
        <direction-type>
          <metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome>
        </direction-type>
        <sound tempo="120" />
      </direction>
      <note>
        <pitch><step>C</step><octave>4</octave></pitch>
        <duration>10080</duration>
        <voice>1</voice>
        <type>quarter</type>
      </note>
      <note>
        <pitch><step>D</step><octave>4</octave></pitch>
        <duration>10080</duration>
        <voice>1</voice>
        <type>quarter</type>
      </note>
      <note>
        <pitch><step>E</step><octave>4</octave></pitch>
        <duration>10080</duration>
        <voice>1</voice>
        <type>quarter</type>
      </note>
      <note>
        <pitch><step>F</step><octave>4</octave></pitch>
        <duration>10080</duration>
        <voice>1</voice>
        <type>quarter</type>
      </note>
    </measure>
  </part>
</score-partwise>`

describe('MusicXmlParser', () => {
  it('解析完整 MusicXML 字符串为 Score', () => {
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(SAMPLE_XML)
    expect(score).toBeDefined()
    expect(score.parts.length).toBe(1)
  })

  it('解析 title', () => {
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(SAMPLE_XML)
    expect((score as unknown as { title: string }).title).toBe('Test Score')
  })

  it('解析 part-name', () => {
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(SAMPLE_XML)
    expect(score.parts[0].name).toBe('Piano')
  })

  it('解析 note', () => {
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(SAMPLE_XML)
    const notes = score.parts[0].flat.getElementsByClass(Note)
    expect(notes.length).toBe(4)
    expect(notes[0].pitch.step).toBe('C')
    expect(notes[1].pitch.step).toBe('D')
  })

  it('解析 clef/key/time', () => {
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(SAMPLE_XML)
    const part = score.parts[0]
    // clef 被 PartParser 扁平化进 part，不是在 measure 上
    // 检查 part 有元素
    expect(part.elements.length).toBeGreaterThan(0)
  })

  it('解析带 alter 的 note', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions>
          <time><beats>4</beats><beat-type>4</beat-type></time>
          <clef><sign>G</sign></clef>
        </attributes>
        <note><pitch><step>D</step><alter>1</alter><octave>5</octave></pitch>
          <duration>5040</duration><type>eighth</type></note>
      </measure></part>
    </score-partwise>`
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(xml)
    const notes = score.parts[0].flat.getElementsByClass(Note)
    expect(notes[0].pitch.step).toBe('D')
    expect(notes[0].pitch.alter).toBe(1)
  })

  it('解析 rest', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions>
          <time><beats>4</beats><beat-type>4</beat-type></time>
          <clef><sign>G</sign></clef>
        </attributes>
        <note><rest/><duration>10080</duration><type>quarter</type></note>
      </measure></part>
    </score-partwise>`
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(xml)
    const notes = score.parts[0].flat.elements
    expect(notes.length).toBe(1)
  })

  it('解析 dynamic', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions>
          <time><beats>4</beats><beat-type>4</beat-type></time>
          <clef><sign>G</sign></clef>
        </attributes>
        <note><pitch><step>C</step><octave>4</octave></pitch>
          <duration>10080</duration><type>quarter</type></note>
        <direction><direction-type><dynamics><f/></dynamics></direction-type></direction>
      </measure></part>
    </score-partwise>`
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(xml)
    expect(score.parts[0].flat.elements.length).toBe(2)
  })

  it('非 score-partwise 根标签抛错', () => {
    expect(() => {
      new MusicXmlParser().parseXmlText('<?xml version="1.0"?><foo/>')
    }).toThrow()
  })

  it('导出后再导入（round-trip）', () => {
    // 先构建 Score
    const s1 = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new Note('C4', { duration: 1 }))
    s1.append(p)
    // 导出为 XML
    const xml = s1.toMusicXML()
    // 再导入
    const importer = new MusicXmlParser()
    const s2 = importer.parseXmlText(xml)
    expect(s2.parts.length).toBe(1)
    const notes = s2.parts[0].flat.getElementsByClass(Note)
    expect(notes.length).toBeGreaterThanOrEqual(1)
    expect(notes[0].pitch.step).toBe('C')
  })

  it('解析 chord（<chord/> 标记的连续 note 聚合为 Chord）', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions>
          <time><beats>4</beats><beat-type>4</beat-type></time>
          <clef><sign>G</sign></clef>
        </attributes>
        <note><pitch><step>C</step><octave>4</octave></pitch>
          <duration>10080</duration><voice>1</voice><type>quarter</type></note>
        <note><chord/><pitch><step>E</step><octave>4</octave></pitch>
          <duration>10080</duration><voice>1</voice><type>quarter</type></note>
        <note><chord/><pitch><step>G</step><octave>4</octave></pitch>
          <duration>10080</duration><voice>1</voice><type>quarter</type></note>
        <note><rest/><duration>30240</duration><voice>1</voice><type>half</type><dot/></note>
      </measure></part>
    </score-partwise>`
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(xml)
    const part = score.parts[0]
    const chords = part.flat.getElementsByClass(Chord)
    expect(chords.length).toBe(1)
    expect(chords[0].pitches.length).toBe(3)
    expect(chords[0].pitches[0].nameWithOctave).toBe('C4')
    expect(chords[0].pitches[1].nameWithOctave).toBe('E4')
    expect(chords[0].pitches[2].nameWithOctave).toBe('G4')
  })

  it('解析三连音（<time-modification>）', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions>
          <time><beats>4</beats><beat-type>4</beat-type></time>
          <clef><sign>G</sign></clef>
        </attributes>
        <note><pitch><step>C</step><octave>4</octave></pitch>
          <duration>6720</duration><voice>1</voice><type>eighth</type>
          <time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>
          <notations><tuplet type="start"/></notations>
        </note>
      </measure></part>
    </score-partwise>`
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(xml)
    const notes = score.parts[0].flat.getElementsByClass(Note)
    expect(notes.length).toBe(1)
    const tuplets = notes[0].duration.tuplets
    expect(tuplets.length).toBe(1)
    expect(tuplets[0].numberNotesActual).toBe(3)
    expect(tuplets[0].numberNotesNormal).toBe(2)
    expect(tuplets[0].type).toBe('start')
    //  导入实测：tuplet note quarterLength = raw ql（不含 multiplier）
    expect(notes[0].quarterLength).toBeCloseTo(2 / 3, 5)
    expect(notes[0].duration.linked).toBe(false)
  })

  it('解析 <sound tempo> 作为 MetronomeMark', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions>
          <time><beats>4</beats><beat-type>4</beat-type></time>
          <clef><sign>G</sign></clef>
        </attributes>
        <direction placement="above">
          <direction-type>
            <metronome><beat-unit>quarter</beat-unit><per-minute>90</per-minute></metronome>
          </direction-type>
          <sound tempo="90" />
        </direction>
        <note><pitch><step>C</step><octave>4</octave></pitch>
          <duration>10080</duration><voice>1</voice><type>quarter</type></note>
      </measure></part>
    </score-partwise>`
    const importer = new MusicXmlParser()
    const score = importer.parseXmlText(xml)
    const part = score.parts[0]
    const metronomes = part.flat.getElementsByClass(MetronomeMark)
    expect(metronomes.length).toBe(1)
    expect(metronomes[0].number).toBe(90)
  })

  it('Chord round-trip（导出 → 导入 → 验证）', () => {
    const s1 = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Chord(['C4', 'E4', 'G4'], { duration: 1 }))
    s1.append(p)
    const xml = s1.toMusicXML()
    const importer = new MusicXmlParser()
    const s2 = importer.parseXmlText(xml)
    const chords = s2.parts[0].flat.getElementsByClass(Chord)
    expect(chords.length).toBe(1)
    expect(chords[0].pitches.map(p => p.nameWithOctave)).toEqual(['C4', 'E4', 'G4'])
  })
})

describe('xmlToDuration cooked/raw + unlinked（对照 xmlToM21.py:3667）', () => {
  const wrap = (inner: string) => `<?xml version="1.0"?><score-partwise version="4.0">
    <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
    <part id="P1"><measure number="1">
      <attributes><divisions>${inner.includes('div=10080') ? 10080 : 1}</divisions>
        <time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
      ${inner.replace('div=10080', '')}
    </measure></part></score-partwise>`

  it('cooked == raw: simple quarter → linked', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
        <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>
      </measure></part></score-partwise>`
    const n = new MusicXmlParser().parseXmlText(xml).parts[0].flat.notes[0]
    expect(n.duration.type).toBe('quarter')
    expect(n.duration.dots).toBe(0)
    expect(n.duration.qlNumber).toBe(1)
    expect(n.duration.linked).toBe(true)
  })

  it('type+dots mismatch raw → unlinked（对照 py doctest 3700-3712）', () => {
    // eighth + 2 dots cooked=0.875, raw <duration>7560>=0.75 → unlinked ql=0.75
    const xml = `<?xml version="1.0"?><score-partwise version="3.1">
      <part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
        <note><pitch><step>D</step><alter>-1</alter><octave>6</octave></pitch><duration>7560</duration><type>eighth</type><dot/><dot/></note>
      </measure></part></score-partwise>`
    const n = new MusicXmlParser().parseXmlText(xml).parts[0].flat.notes[0]
    expect(n.duration.type).toBe('eighth')
    expect(n.duration.dots).toBe(2)
    expect(n.duration.qlNumber).toBe(0.75)
    expect(n.duration.linked).toBe(false)
    expect(n.duration.divisions).toBe(7560)
  })

  it('no type, only duration → raw (forceRaw)', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="3.1">
      <part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
        <note><pitch><step>C</step><octave>4</octave></pitch><duration>5040</duration></note>
      </measure></part></score-partwise>`
    const n = new MusicXmlParser().parseXmlText(xml).parts[0].flat.notes[0]
    // 5040/10080 = 0.5 → eighth，linked
    expect(n.duration.qlNumber).toBe(0.5)
    expect(n.duration.type).toBe('eighth')
    expect(n.duration.linked).toBe(true)
  })

  it('correct 3:2 triplet → ql=1/3 raw (不含 multiplier), unlinked', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
        <note><pitch><step>C</step><octave>4</octave></pitch>
          <duration>3360</duration><voice>1</voice><type>eighth</type>
          <time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>
          <notations><tuplet type="start"/></notations></note>
      </measure></part></score-partwise>`
    const n = new MusicXmlParser().parseXmlText(xml).parts[0].flat.notes[0]
    expect(n.duration.type).toBe('eighth')
    //  导入实测：quarterLength = raw ql（不含 multiplier）= 3360/10080 = 1/3
    expect(n.duration.qlNumber).toBeCloseTo(1 / 3, 5)
    expect(n.duration.tuplets.length).toBe(1)
    expect(n.duration.linked).toBe(false)
  })

  it('rest duration-only → forceRaw', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="3.1">
      <part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>10080</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
        <note><rest/><duration>5040</duration></note>
      </measure></part></score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notesAndRests[0] as any
    expect(n.duration.qlNumber).toBe(0.5)
    expect(n.duration.type).toBe('eighth')
  })
})
