import { describe, it, expect } from 'vitest'
import { Score } from '@engine/stream/Score'
import { Part } from '@engine/stream/Score'
import { StaffGroup } from '@engine/layout'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { ScoreExporter } from '@engine/musicxml/toMusicXml'

/**
 * <part-group> 导出测试（对照 toMusicXml.py:2130 staffGroupToXmlPartGroup + setPartList）。
 *
 * 实测：StaffGroup([p1,p2], name='Voices', symbol='brace', barTogether=False)
 *   → <part-group type="start"><group-name>Voices</group-name>
 *      <group-symbol>brace</group-symbol><group-barline>no</group-barline></part-group>
 * 且 <part-group type="start"/> 在 P1 的 <score-part> 之前，
 *    <part-group type="stop"/> 在 P2 的 <score-part> 之后。
 */
function makeScoreWithGroup(): Score {
  const s = new Score()
  const p1 = new Part({ id: 'P1' })
  const p2 = new Part({ id: 'P2' })
  const p3 = new Part({ id: 'P3' })
  const m1 = new Measure({ number: 1 }); m1.append(new Note('C4', { duration: 1 })); p1.append(m1)
  const m2 = new Measure({ number: 1 }); m2.append(new Note('E4', { duration: 1 })); p2.append(m2)
  const m3 = new Measure({ number: 1 }); m3.append(new Note('G4', { duration: 1 })); p3.append(m3)
  s.append(p1); s.append(p2); s.append(p3)
  const sg = new StaffGroup([p1 as never, p2 as never], { name: 'Voices', symbol: 'brace', barTogether: false })
  s.insert(0, sg as never)
  return s
}

describe('ScoreExporter <part-group> 导出', () => {
  it('StaffGroup → <part-group type="start">', () => {
    const s = makeScoreWithGroup()
    const xml = new ScoreExporter(s).parse()
    expect(xml).toContain('<part-group number="1" type="start"><group-name>Voices</group-name><group-symbol>brace</group-symbol><group-barline>no</group-barline></part-group>')
  })
  it('start 在 P1 score-part 之前，stop 在 P2 score-part 之后', () => {
    const s = makeScoreWithGroup()
    const xml = new ScoreExporter(s).parse()
    const idxStart = xml.indexOf('type="start"')
    const idxP1 = xml.indexOf('id="P1"')
    const idxP2 = xml.indexOf('id="P2"')
    const idxStop = xml.indexOf('type="stop"')
    expect(idxStart).toBeLessThan(idxP1)
    expect(idxP2).toBeLessThan(idxStop)
  })
  it('P3 不在组内 → 无额外 part-group', () => {
    const s = makeScoreWithGroup()
    const xml = new ScoreExporter(s).parse()
    const startCount = (xml.match(/type="start"/g) ?? []).length
    const stopCount = (xml.match(/type="stop"/g) ?? []).length
    expect(startCount).toBe(1)
    expect(stopCount).toBe(1)
  })
  it('barTogether=true → group-barline=yes', () => {
    const s = new Score()
    const p1 = new Part({ id: 'P1' }); const p2 = new Part({ id: 'P2' })
    p1.append(new Measure({ number: 1 })); p2.append(new Measure({ number: 1 }))
    s.append(p1); s.append(p2)
    s.insert(0, new StaffGroup([p1 as never, p2 as never], { symbol: 'bracket' }) as never)
    const xml = new ScoreExporter(s).parse()
    expect(xml).toContain('<group-barline>yes</group-barline>')
    expect(xml).toContain('<group-symbol>bracket</group-symbol>')
  })
})
