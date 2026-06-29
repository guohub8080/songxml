import { describe, it, expect } from 'vitest'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'
import { Score, Part, Note, TrebleClef, KeySignature, TimeSignature, MetronomeMark, Dynamic } from '../../src/engine/index'
import { Piano } from '@engine/instrument'

describe('toMusicXml 深化: score-instrument/midi-instrument', () => {
  it('导出 score-instrument + midi-instrument', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Piano())
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).toContain('<score-instrument')
    expect(xml).toContain('<instrument-name>Piano</instrument-name>')
    expect(xml).toContain('<midi-instrument')
    expect(xml).toContain('<midi-program>1</midi-program>')
  })
})

describe('toMusicXml 深化: composer', () => {
  it('导出 creator type=composer', () => {
    const s = new Score({ composer: 'Bach' })
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).toContain('<creator type="composer">Bach</creator>')
  })
})

describe('toMusicXml 深化: barline 导出', () => {
  it('final barline', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 4 }))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).toContain('<bar-style>light-heavy</bar-style>')
  })
})

describe('toMusicXml 深化: 完整文档结构', () => {
  it('所有主要元素都在', () => {
    const s = new Score({ title: 'Test', composer: 'Anonymous' })
    const p = new Part({ id: 'P1', name: 'Flute' })
    p.append(new TrebleClef())
    p.append(new KeySignature({ fifths: 2 }))
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new MetronomeMark({ number: 120 }))
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Dynamic('f'))
    p.append(new Note('D4', { duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    p.append(new Note('F4', { duration: 1 }))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()

    // 文档头
    expect(xml).toContain('<?xml version="1.0"')
    expect(xml).toContain('<score-partwise version="4.0">')
    // work
    expect(xml).toContain('<work-title>Test</work-title>')
    // identification
    expect(xml).toContain('<creator type="composer">Anonymous</creator>')
    expect(xml).toContain('<software>SongXML Builder</software>')
    expect(xml).toContain('<encoding-date>')
    // defaults
    expect(xml).toContain('<scaling>')
    expect(xml).toContain('<millimeters>7</millimeters>')
    // part-list
    expect(xml).toContain('<part-list>')
    expect(xml).toContain('<score-part id="P1">')
    expect(xml).toContain('<part-name>Flute</part-name>')
    // measure
    expect(xml).toContain('<measure implicit="no" number="1">')
    expect(xml).toContain('<divisions>10080</divisions>')
    expect(xml).toContain('<key><fifths>2</fifths></key>')
    expect(xml).toContain('<time>')
    expect(xml).toContain('<clef>')
    expect(xml).toContain('<sound tempo="120"')
    // notes
    expect(xml).toContain('<note>')
    expect((xml.match(/<note>/g) || []).length).toBe(4)
    // dynamic
    expect(xml).toContain('<dynamics default-x="-36" default-y="-80"><f /></dynamics>')
    // barline
    expect(xml).toContain('<bar-style>light-heavy</bar-style>')
    // 文档尾
    expect(xml).toContain('</score-partwise>')
  })
})
