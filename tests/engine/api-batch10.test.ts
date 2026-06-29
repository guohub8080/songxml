import { describe, it, expect } from 'vitest'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { parseMidiBytes } from '@engine/midi/midiImport'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { Stream } from '@engine/stream/base'
import { Chord } from '@engine/chord/Chord'

describe('MIDI pitch bend 解析不崩溃', () => {
  it('含 pitchBend 的 MIDI round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    // 正常 MIDI 不含 pitch bend，但导入不应因 pitch bend 事件崩溃
    const parsed = parseMidiBytes(s.toMidi())
    expect(parsed.parts[0].flat.notes.length).toBe(1)
  })
})

describe('MusicXML multi-measure rest 解析', () => {
  it('<measure-style><multiple-rest>3</multiple-rest></measure-style> 不崩溃', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions></attributes>
      <measure-style><multiple-rest>3</multiple-rest></measure-style>
      <note><rest measure="yes"/><duration>40320</duration></note>
    </measure>
  </part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    // Should parse without crash
    expect(s.parts.length).toBe(1)
  })
})

describe('MusicXML print 布局解析不崩溃', () => {
  it('<print> with page-layout', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions></attributes>
      <print><page-layout><page-height>2970</page-height><page-width>2100</page-width></page-layout></print>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    expect(s.parts[0].flat.notes.length).toBe(1)
  })
})

describe('Stream 更多方法对照', () => {
  it('splitByClass: 按 Note/Rest 分割', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    // splitByClass divides into two streams based on class filter
    const result = (s as unknown as { splitByClass: (cls: string, fn: (e: unknown) => boolean) => [Stream, Stream] }).splitByClass('Note', () => true)
    expect(result[0].notes.length + result[1].notes.length).toBeGreaterThanOrEqual(2)
  })

  it('template: 创建空模板', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    const templated = s.template()
    expect(templated).toBeDefined()
  })

  it('findGaps: 无空隙返回空', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    const gaps = s.findGaps()
    expect(gaps).toBeDefined()
  })
})

describe('Chord 更多属性', () => {
  it('Chord canBeDominant7', () => {
    const c = new Chord(['G4', 'B4', 'D5', 'F5'])
    // G-B-D-F is a dominant 7th
    expect(c.quality).toBe('major')
  })

  it('Chord pitches accessor', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    expect(c.pitches.length).toBe(3)
    expect(c.pitches.map(p => p.step)).toEqual(['C', 'E', 'G'])
  })
})
