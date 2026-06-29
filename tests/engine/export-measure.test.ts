import { describe, it, expect } from 'vitest'
import { Score } from '@engine/stream/Score'
import { Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { BassClef } from '@engine/clef/Clef'
import { Repeat } from '@engine/bar/Repeat'
import { Interval } from '@engine/interval/Interval'
import { ScoreExporter, intervalToXmlTranspose } from '@engine/musicxml/toMusicXml'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'

/**
 * 区2-B：MeasureExporter 主流程补全。
 *
 * 实测：
 *   Repeat('start') → <barline location="left"><repeat direction="forward" /></barline>
 *   Repeat('end')   → <barline location="right"><repeat direction="backward" /></barline>
 *   Interval('P5')  → <transpose><diatonic>4</diatonic><chromatic>7</chromatic></transpose>
 */
function render(score: Score): string {
  return new ScoreExporter(score).parse()
}

describe('Repeat 导出（对照 toMusicXml.py repeatToXml）', () => {
  it('start → left barline + repeat forward，无 bar-style', () => {
    const r = new Repeat('start')
    const xml = renderToXmlFragment(r.toElement())
    expect(xml).toBe('<barline location="left"><repeat direction="forward" /></barline>')
  })
  it('end → right barline + repeat backward，无 times 不输出 times', () => {
    const r = new Repeat('end')
    const xml = renderToXmlFragment(r.toElement())
    expect(xml).toBe('<barline location="right"><repeat direction="backward" /></barline>')
  })
  it('end with times → 输出 times 属性', () => {
    const r = new Repeat('end', { times: 3 })
    const xml = renderToXmlFragment(r.toElement())
    expect(xml).toBe('<barline location="right"><repeat direction="backward" times="3" /></barline>')
  })
})

describe('intervalToXmlTranspose（对照 toMusicXml.py:7478）', () => {
  it('P5 → diatonic=4 chromatic=7', () => {
    const xml = renderToXmlFragment(intervalToXmlTranspose(new Interval('P5')))
    expect(xml).toBe('<transpose><diatonic>4</diatonic><chromatic>7</chromatic></transpose>')
  })
  it('A13 → diatonic=5 chromatic=10 octave-change=1', () => {
    const xml = renderToXmlFragment(intervalToXmlTranspose(new Interval('A13')))
    expect(xml).toBe('<transpose><diatonic>5</diatonic><chromatic>10</chromatic><octave-change>1</octave-change></transpose>')
  })
  it('-M6 → diatonic=-5 chromatic=-9', () => {
    const xml = renderToXmlFragment(intervalToXmlTranspose(new Interval('-M6')))
    expect(xml).toBe('<transpose><diatonic>-5</diatonic><chromatic>-9</chromatic></transpose>')
  })
  it('-M9 → diatonic=-1 chromatic=-2 octave-change=-1', () => {
    const xml = renderToXmlFragment(intervalToXmlTranspose(new Interval('-M9')))
    expect(xml).toBe('<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic><octave-change>-1</octave-change></transpose>')
  })
})

describe('wrapObjectInAttributes（mid-measure clef，对照 toMusicXml.py:6725）', () => {
  it('mid-measure Clef 包 <attributes>', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 })
    m.append(new Note('C4', { duration: 1 }))
    m.append(new BassClef())  // mid-measure
    m.append(new Note('D4', { duration: 1 }))
    p.append(m); s.append(p)
    const xml = render(s)
    expect(xml).toContain('<attributes><clef><sign>F</sign><line>4</line></clef></attributes>')
  })
  it('measure 起始 Clef 不被包（已在 setMxAttributes 发）', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 })
    m.clef = new BassClef()  // 起始 clef
    m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const xml = render(s)
    // 起始 clef 在 <attributes> 内但不重复包
    const attrsMatches = xml.match(/<attributes>/g) ?? []
    expect(attrsMatches.length).toBe(1)
  })
})
