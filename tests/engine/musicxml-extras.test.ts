import { describe, it, expect } from 'vitest'
import { Score, Part, Note, TimeSignature } from '@engine/index'
import { Measure } from '@engine/stream/measure'
import { ChordSymbol } from '@engine/harmony/ChordSymbol'
import { PageLayout, ScoreLayout } from '@engine/layout'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'

/**
 * musicxml 4 项补全测试。
 * 期望值对照 Python 实测（/musicxml_full_verify.py）：
 *   1. layout: <print> 含 <page-layout><page-height>2000</page-height>
 *   2. divisions: 第一个 measure 有 <divisions>
 *   3. voice: <voice> 存在
 *   4. harmony: <harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>
 */

describe('musicxml-1: layout print/PageLayout 导出', () => {
  it('ScoreLayout + PageLayout → <print><page-layout>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    // 加 PageLayout
    const sl = new ScoreLayout()
    const pl = new PageLayout({ pageHeight: 2000, pageWidth: 1500, pageNumber: 1 })
    sl.pageLayout = pl
    s.insert(0, sl as never)
    const xml = s.toMusicXML()
    expect(xml).toContain('<page-layout')
    expect(xml).toContain('<page-height>2000</page-height>')
    expect(xml).toContain('<page-width>1500</page-width>')
  })
  it('无 layout 时不输出 <print>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).not.toContain('<print')
  })
})

describe('musicxml-2: divisions per measure', () => {
  it('第一个 measure 输出 <divisions>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<divisions>')
  })
})

describe('musicxml-3: voice 导出', () => {
  it('单声部（voice=1）省略 <voice>，对齐参考行为', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).not.toContain('<voice>')
  })

  it('多声部（voice=2）输出 <voice>2</voice>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 1, voice: 2 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<voice>2</voice>')
  })
})

describe('musicxml-4: harmony 导出', () => {
  it('ChordSymbol("C") → <harmony><root><root-step>C</root-step></root><kind>major</kind>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.insert(0, new ChordSymbol('C') as never)
    p.append(new Note('C4', { duration: 2 }))
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<harmony>')
    expect(xml).toContain('<root-step>C</root-step>')
    expect(xml).toContain('<kind')
    expect(xml).toContain('major')
  })
  it('ChordSymbol("Dm") → kind=minor', () => {
    const cs = new ChordSymbol('Dm')
    expect(cs.root).toBe('D')
    expect(cs.chordKindStr).toBe('m')
    expect(cs.chordKind).toBe('minor')
  })
  it('ChordSymbol("G7") → kind=dominant', () => {
    const cs = new ChordSymbol('G7')
    expect(cs.root).toBe('G')
    expect(cs.chordKind).toBe('dominant')
  })
  it('ChordSymbol("C/E") → bass=E', () => {
    const cs = new ChordSymbol('C/E')
    expect(cs.root).toBe('C')
    expect(cs.bass).toBe('E')
  })
})

describe('musicxml-4: harmony 导入（round-trip）', () => {
  it('解析 <harmony> → ChordSymbol', () => {
    // 先导出
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.insert(0, new ChordSymbol('C') as never)
    p.append(new Note('C4', { duration: 2 }))
    s.append(p)
    const xml = s.toMusicXML()
    // 再导入
    const importer = new MusicXmlParser()
    const s2 = importer.parseXmlText(xml)
    const part = s2.parts[0]
    const harmonies = part.flat.getElementsByClass('ChordSymbol')
    expect(harmonies.length).toBe(1)
    expect((harmonies[0] as { root: string }).root).toBe('C')
  })
})
