import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * MusicXML 导入对照测试。
 * 对照 converter.parse(xml) 的解析结果。
 * 验证：解析后的 Score 结构（parts, measures, notes）与参考一致。
 */

function parseXml(xml: string): Score {
  const imp = new MusicXmlParser()
  return imp.parseXmlText(xml)
}

const SIMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`

describe('MusicXML 导入', () => {
  it('基础解析：2 个四分音符', () => {
    const s = parseXml(SIMPLE_XML)
    expect(s.parts.length).toBe(1)
    const p = s.parts[0]
    // 参考：Part elements = [Instrument, Measure]
    // 我们的 Part 有 Measure（可能无 Instrument）
    const measures = p.getElementsByClass('Measure' as never) as unknown as { elements: readonly { pitch?: { nameWithOctave: string }; quarterLength: number; offset: number }[]; notesAndRests: { pitch?: { nameWithOctave: string }; quarterLength: number; offset: number }[] }[]
    // 或者直接找 notes
    const allNotes = p.flat.notes
    expect(allNotes.length).toBe(2)
    expect(allNotes[0].pitch?.nameWithOctave).toBe('C4')
    expect(allNotes[0].quarterLength).toBe(1)
    expect(allNotes[1].pitch?.nameWithOctave).toBe('D4')
    expect(allNotes[1].quarterLength).toBe(1)
  })

  it('解析拍号', () => {
    const s = parseXml(SIMPLE_XML)
    const p = s.parts[0]
    // 拍号在 measure.timeSignature 属性上（对照参考）
    const measures = p.getElementsByClass('Measure' as never) as unknown as { timeSignature?: { beats: number; beatType: number } }[]
    if (measures.length > 0 && measures[0].timeSignature) {
      expect(measures[0].timeSignature.beats).toBe(4)
      expect(measures[0].timeSignature.beatType).toBe(4)
    } else {
      // 或者展平到 Part 里
      const allEls = [...p.elements, ...p.elements.flatMap(e => (e as unknown as { elements?: unknown[] }).elements ?? [])]
      const ts = allEls.find(e => e && typeof e === 'object' && 'classes' in e && (e as { classes: string[] }).classes.includes('TimeSignature')) as unknown as { beats: number; beatType: number } | undefined
      expect(ts).toBeDefined()
      expect(ts!.beats).toBe(4)
    }
  })

  it('解析带附点的音符', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>15120</duration><type>quarter</type><dot/></note>
    </measure>
  </part>
</score-partwise>`
    const s = parseXml(xml)
    const notes = s.parts[0].flat.notes
    expect(notes[0].quarterLength).toBe(1.5)
  })

  it('解析休止符', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions></attributes>
      <note><rest/><duration>10080</duration><type>quarter</type></note>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = parseXml(xml)
    const p = s.parts[0]
    expect(p.flat.notesAndRests.length).toBe(2)
    expect(p.flat.notesAndRests[0].isRest).toBe(true)
    expect(p.flat.notes.length).toBe(1)
  })

  it('解析临时记号', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions></attributes>
      <note><pitch><step>C</step><alter>1</alter><octave>4</octave></pitch><duration>10080</duration><type>quarter</type><accidental>sharp</accidental></note>
    </measure>
  </part>
</score-partwise>`
    const s = parseXml(xml)
    const notes = s.parts[0].flat.notes
    expect(notes[0].pitch.alter).toBe(1)
    expect(notes[0].pitch.name).toBe('C#')
  })

  it('解析和弦', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <note><pitch><step>G</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = parseXml(xml)
    const p = s.parts[0]
    // 参考：2 elements — a Chord(C4,E4) + Note(G4)
    expect(p.flat.notesAndRests.length).toBe(2)
    // First is chord (C4+E4)
    const first = p.flat.notesAndRests[0]
    expect(first.classes.includes('Chord')).toBe(true)
    if (first.classes.includes('Chord')) {
      const ch = first as unknown as { notes: { pitch: { nameWithOctave: string } }[] }
      expect(ch.notes.map(n => n.pitch.nameWithOctave)).toContain('C4')
      expect(ch.notes.map(n => n.pitch.nameWithOctave)).toContain('E4')
    }
    // Second is G4
    expect(p.flat.notesAndRests[1].pitch?.nameWithOctave).toBe('G4')
  })

  it('解析调号', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>10080</divisions>
        <key><fifths>2</fifths></key>
      </attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = parseXml(xml)
    const p = s.parts[0]
    // 调号在 measure.keySignature 属性上
    const measures = p.getElementsByClass('Measure' as never) as unknown as { keySignature?: { fifths: number } }[]
    if (measures.length > 0 && measures[0].keySignature) {
      expect(measures[0].keySignature.fifths).toBe(2)
    } else {
      // 或者展平到 Part 里
      const allEls = [...p.elements, ...p.elements.flatMap(e => (e as unknown as { elements?: unknown[] }).elements ?? [])]
      const ks = allEls.find(e => e && typeof e === 'object' && 'classes' in e && (e as { classes: string[] }).classes.includes('KeySignature')) as unknown as { fifths: number } | undefined
      expect(ks).toBeDefined()
      expect(ks!.fifths).toBe(2)
    }
  })

  it('解析多小节', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>40320</duration><type>whole</type></note>
    </measure>
    <measure number="2">
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>40320</duration><type>whole</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = parseXml(xml)
    const p = s.parts[0]
    // 我们的解析器把 measure 内容展平到 Part 里，或保留 Measure 结构
    const allNotes = p.flat.notes
    expect(allNotes.map(n => n.pitch?.nameWithOctave)).toEqual(['C4', 'D4'])
  })

  it('Round-trip: 导出 → 导入 → 对比音高', () => {
    const orig = new Score({ title: 'rt' })
    const part = new Part({ id: 'P1' })
    part.append(new TimeSignature({ beats: 4, beatType: 4 }))
    part.append(new Note('E4', { duration: 1 }))
    part.append(new Note('G4', { duration: 1 }))
    part.append(new Note('B4', { duration: 2 }))
    orig.append(part)
    const xml = orig.toMusicXML()
    const parsed = parseXml(xml)
    const notes = parsed.parts[0].flat.notes
    expect(notes.map(n => n.pitch?.nameWithOctave)).toEqual(['E4', 'G4', 'B4'])
    expect(notes.map(n => n.quarterLength)).toEqual([1, 1, 2])
  })
})
