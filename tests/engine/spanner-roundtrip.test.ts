import { describe, it, expect } from 'vitest'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Slur, Crescendo, Diminuendo, Ottava } from '@engine/spanner/Spanners'
import { Spanner } from '@engine/spanner/Spanner'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'
import { Score, Part } from '../../src/engine/index'

// ============================================================================
// 双向关联测试（对照 base.py:1193 getSpannerSites）
// ============================================================================

describe('Spanner 双向关联 — getSpannerSites', () => {
  it('addSpannedElements 后被跨越元素能反查到 Spanner', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const slur = new Slur([n1, n2])
    expect(n1.getSpannerSites()).toContain(slur)
    expect(n2.getSpannerSites()).toContain(slur)
  })

  it('未跨越的元素查不到', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const n3 = new Note('E4')
    new Slur([n1, n2])
    expect(n3.getSpannerSites()).toHaveLength(0)
  })

  it('按 class 过滤', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const slur = new Slur([n1, n2])
    // 'Slur' 命中，'Crescendo' 不命中
    expect(n1.getSpannerSites('Slur')).toContain(slur)
    expect(n1.getSpannerSites('Crescendo')).toHaveLength(0)
    // 多 class 过滤
    expect(n1.getSpannerSites(['Crescendo', 'Slur'])).toContain(slur)
  })

  it('Crescendo 起止元素都能反查', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const cresc = new Crescendo([n1, n2])
    expect(n1.getSpannerSites('Crescendo')).toContain(cresc)
    expect(n2.getSpannerSites('DynamicWedge')).toContain(cresc)
  })

  it('replaceSpannedElement 同步维护反向引用', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const n3 = new Note('E4')
    const slur = new Slur([n1, n2])
    expect(n2.getSpannerSites()).toContain(slur)
    slur.replaceSpannedElement(n2, n3)
    // n2 不再被跨越，n3 取代它
    expect(n2.getSpannerSites()).not.toContain(slur)
    expect(n3.getSpannerSites()).toContain(slur)
  })

  it('addSpannedElements 去重（同一元素不重复登记）', () => {
    const n1 = new Note('C4')
    const slur = new Slur()
    slur.addSpannedElements(n1)
    slur.addSpannedElements(n1)
    expect(slur.getSpannedElements()).toHaveLength(1)
    expect(n1.getSpannerSites()).toHaveLength(1)
  })
})

describe('Spanner — isFirst / isLast / completeStatus', () => {
  it('isFirst/isLast 判定', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const n3 = new Note('E4')
    const span = new Spanner([n1, n2, n3])
    expect(span.isFirst(n1)).toBe(true)
    expect(span.isLast(n3)).toBe(true)
    expect(span.isFirst(n2)).toBe(false)
    expect(span.isLast(n1)).toBe(false)
  })

  it('completeStatus 默认 false，手动置 true', () => {
    const slur = new Slur([new Note('C4'), new Note('D4')])
    expect(slur.completeStatus).toBe(false)
    slur.completeStatus = true
    expect(slur.completeStatus).toBe(true)
  })

  it('insertFirstSpannedElement 插到首位', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const n3 = new Note('E4')
    const span = new Spanner([n2, n3])
    span.insertFirstSpannedElement(n1)
    expect(span.getSpannedElements()[0]).toBe(n1)
    expect(span.isFirst(n1)).toBe(true)
  })
})

// ============================================================================
// 端到端往返测试（导入 → Score → 导出）
// ============================================================================

const HEAD = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">`
const TAIL = `</part></score-partwise>`

function roundtrip(measureXml: string): string {
  const xml = HEAD + measureXml + TAIL
  const importer = new MusicXmlParser()
  const score = importer.parseXmlText(xml)
  return new GeneralObjectExporter(score).parse()
}

describe('Spanner 往返 — slur 导入再导出', () => {
  const measure = `<measure number="1">
    <attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <notations><slur number="1" type="start"/></notations></note>
    <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <notations><slur number="1" type="stop"/></notations></note>
  </measure>`

  it('导出后仍含 <slur type="start"> 和 <slur type="stop">', () => {
    const out = roundtrip(measure)
    expect(out).toContain('slur number="2" type="start"')
    expect(out).toContain('slur number="2" type="stop"')
  })
})

describe('Spanner 往返 — crescendo 导入再导出', () => {
  const measure = `<measure number="1">
    <attributes><divisions>10080</divisions></attributes>
    <direction placement="below"><direction-type><wedge type="crescendo" number="1" spread="0"/></direction-type></direction>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    <direction placement="below"><direction-type><wedge number="1" type="stop"/></direction-type></direction>
    <note><pitch><step>E</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
  </measure>`

  it('导出后仍含 <wedge ... type="crescendo"> 和 <wedge ... type="stop">', () => {
    const out = roundtrip(measure)
    expect(out).toContain('type="crescendo"')
    expect(out).toContain('type="stop"')
  })
})

describe('Spanner 往返 — ottava 导入再导出', () => {
  const measure = `<measure number="1">
    <attributes><divisions>10080</divisions></attributes>
    <direction placement="above"><direction-type><octave-shift number="1" size="8" type="down"/></direction-type></direction>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    <direction placement="above"><direction-type><octave-shift type="stop" size="8" number="1"/></direction-type></direction>
    <note><pitch><step>E</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
  </measure>`

  it('导出后仍含 <octave-shift>（往返保持）', () => {
    const out = roundtrip(measure)
    expect(out).toContain('<octave-shift')
    // type 应为 down（8va）往返后保持 down
    expect(out).toContain('type="down"')
  })
})

describe('Spanner 往返 — 编程构造 → 导出', () => {
  it('直接构造 Score + Slur → 导出含 slur', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    const n1 = new Note('C4', { duration: 1 })
    const n2 = new Note('D4', { duration: 1 })
    p.append(n1)
    p.append(n2)
    p.insert(0, new Slur([n1, n2]))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).toContain('slur number="1" type="start"')
    expect(xml).toContain('slur number="1" type="stop"')
  })

  it('直接构造 Score + Crescendo → 导出含 wedge', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    const n1 = new Note('C4', { duration: 1 })
    const n2 = new Note('D4', { duration: 1 })
    p.append(n1)
    p.append(n2)
    p.insert(0, new Crescendo([n1, n2]))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).toContain('type="crescendo"')
    expect(xml).toContain('type="stop"')
  })

  it('直接构造 Score + Ottava → 导出含 octave-shift', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    const n1 = new Note('C4', { duration: 1 })
    const n2 = new Note('D4', { duration: 1 })
    p.append(n1)
    p.append(n2)
    p.insert(0, new Ottava('8va', [n1, n2]))
    s.append(p)
    const xml = new GeneralObjectExporter(s).parse()
    expect(xml).toContain('<octave-shift number="1" size="8" type="down"')
    expect(xml).toContain('octave-shift number="1" size="8" type="stop"')
  })
})
