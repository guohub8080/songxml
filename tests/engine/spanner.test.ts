import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { Note } from '@engine/note/Note'
import { Slur, RepeatBracket, Ottava, Line, Glissando, MultiMeasureRest, Spanner, Crescendo, Diminuendo } from '@engine/spanner'
import type { T_OttavaType } from '@engine/spanner'

describe('Spanner 基类', () => {
  it('构造 + addSpannedElements + getSpannedElements', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const sp = new Spanner([n1, n2])
    expect(sp.getSpannedElements()).toHaveLength(2)
    expect(sp.getFirst()).toBe(n1)
    expect(sp.getLast()).toBe(n2)
  })

  it('单个元素构造', () => {
    const n = new Note('C4')
    const sp = new Spanner(n)
    expect(sp.getSpannedElements()).toHaveLength(1)
  })
})

describe('Slur', () => {
  it('start → <slur type="start" />', () => {
    const slur = new Slur([new Note('C4'), new Note('D4')])
    expect(renderToXmlFragment(slur.toStartElement()))
      .toBe('<slur type="start" />')
  })
  it('stop → <slur type="stop" />', () => {
    const slur = new Slur([new Note('C4'), new Note('D4')])
    expect(renderToXmlFragment(slur.toStopElement()))
      .toBe('<slur type="stop" />')
  })
  it('带 placement', () => {
    const slur = new Slur([new Note('C4'), new Note('D4')], { placement: 'above' })
    expect(renderToXmlFragment(slur.toStartElement()))
      .toBe('<slur placement="above" type="start" />')
  })
})

describe('RepeatBracket', () => {
  it('start → <ending number="1" type="start" />', () => {
    const rb = new RepeatBracket([new Note('C4')], { number: 1 })
    expect(renderToXmlFragment(rb.toStartElement()))
      .toBe('<ending number="1" type="start" />')
  })
  it('stop', () => {
    const rb = new RepeatBracket([new Note('C4')], { number: 2 })
    expect(renderToXmlFragment(rb.toStopElement()))
      .toBe('<ending number="2" type="stop" />')
  })
})

describe('Ottava', () => {
  // 注意：MusicXML 的 octave-shift 方向与 参考 反向（对照 toMusicXml.py:3602 shiftDirection(reverse=True)）。
  // 参考 '8va'/'15ma'（上移）→ MusicXML type="down"；参考 '8vb'/'15mb'（下移）→ MusicXML type="up"。
  it('8va → <octave-shift number="1" size="8" type="down" />（方向反转，包在 direction 里）', () => {
    const o = new Ottava('8va', [new Note('C4')])
    const xml = renderToXmlFragment(o.toStartElement())
    expect(xml).toContain('<octave-shift size="8" type="down"')
    expect(xml).toContain('<direction')
    expect(xml).toContain('<direction-type>')
  })
  it('8vb → <octave-shift number="1" size="8" type="up" />（方向反转）', () => {
    const o = new Ottava('8vb', [new Note('C4')])
    const xml = renderToXmlFragment(o.toStartElement())
    expect(xml).toContain('<octave-shift size="8" type="up"')
  })
  it('15ma → size=15（type=down）', () => {
    const o = new Ottava('15ma', [new Note('C4')])
    const xml = renderToXmlFragment(o.toStartElement())
    expect(xml).toContain('<octave-shift size="15" type="down"')
  })
})

describe('Line / Glissando / MultiMeasureRest', () => {
  it('Line start → <bracket line-type="solid" type="start" />', () => {
    const l = new Line([new Note('C4'), new Note('D4')])
    expect(renderToXmlFragment(l.toStartElement()))
      .toBe('<bracket line-type="solid" type="start" />')
  })
  it('Glissando start → <glissando line-type="wavy" type="start" />', () => {
    const g = new Glissando([new Note('C4'), new Note('D4')])
    expect(renderToXmlFragment(g.toStartElement()))
      .toBe('<glissando line-type="wavy" type="start" />')
  })
  it('MultiMeasureRest → <multi-rest>3</multi-rest>', () => {
    const m = new MultiMeasureRest()
    m.numRests = 3
    expect(renderToXmlFragment(m.toElement()))
      .toBe('<multi-rest>3</multi-rest>')
  })
})

describe('Crescendo / Diminuendo', () => {
  // 属性按字母序输出（对齐 ElementTree 序列化）
  it('Crescendo start → <direction><wedge spread="0" type="crescendo" /></direction>', () => {
    const c = new Crescendo([new Note('C4'), new Note('D4')])
    const xml = renderToXmlFragment(c.toStartElement())
    expect(xml).toContain('<direction placement="below">')
    expect(xml).toContain('<wedge spread="0" type="crescendo" />')
  })
  it('Crescendo stop → <wedge spread="15" type="stop" />（对齐参考行为）', () => {
    const c = new Crescendo([new Note('C4'), new Note('D4')])
    const xml = renderToXmlFragment(c.toStopElement())
    expect(xml).toContain('<wedge spread="15" type="stop"')
  })
  it('Diminuendo start → <wedge spread="15" type="diminuendo" />', () => {
    const d = new Diminuendo([new Note('C4'), new Note('D4')])
    const xml = renderToXmlFragment(d.toStartElement())
    expect(xml).toContain('<wedge spread="15" type="diminuendo" />')
  })
})

/**
 * Ottava 移位计算 + MultiMeasureRest numRests/duration 同步。
 * 期望值对照 Python 实测（/ref_ottava2.py）：
 *   8va→magnitude=8/dir=up/semitones=12, 8vb→8/down/-12, 15ma→15/up/24, 15mb→15/down/-24
 *   performTransposition: Ottava('8va') spanned [D#4] → D#5, transposing→false
 */
describe('Ottava 移位计算', () => {
  const cases: Array<[T_OttavaType, number, 'up' | 'down', number]> = [
    ['8va', 8, 'up', 12],
    ['8vb', 8, 'down', -12],
    ['15ma', 15, 'up', 24],
    ['15mb', 15, 'down', -24],
  ]
  for (const [t, mag, dir, semis] of cases) {
    it(`${t}: shiftMagnitude=${mag}, shiftDirection=${dir}, interval=${semis}`, () => {
      const o = new Ottava(t)
      expect(o.shiftMagnitude()).toBe(mag)
      expect(o.shiftDirection()).toBe(dir)
      expect(o.interval()).toBe(semis)
    })
  }

  it('performTransposition: 8va 把 D#4 移到 D#5 且 transposing→false', () => {
    const n = new Note('D#4')
    const o = new Ottava('8va', [n])
    expect(o.transposing).toBe(true)
    o.performTransposition()
    expect(o.transposing).toBe(false)
    expect(n.pitch.nameWithOctave).toBe('D#5')
  })

  it('undoTransposition 反向：8va 移回 D#4 且 transposing→true', () => {
    const n = new Note('D#5')
    const o = new Ottava('8va', [n])
    o.transposing = false
    o.undoTransposition()
    expect(o.transposing).toBe(true)
    expect(n.pitch.nameWithOctave).toBe('D#4')
  })

  it('8vb performTransposition 下移八度', () => {
    const n = new Note('C5')
    const o = new Ottava('8vb', [n])
    o.performTransposition()
    expect(n.pitch.nameWithOctave).toBe('C4')
  })
})

describe('MultiMeasureRest numRests / duration 同步', () => {
  it('numRests 设值不再崩溃（修复 duration 未初始化回归）', () => {
    const m = new MultiMeasureRest()
    expect(() => { m.numRests = 3 }).not.toThrow()
    expect(m.numRests).toBe(3)
  })

  it('numRests 同步 duration.quarterLength = numRests × 4', () => {
    const m = new MultiMeasureRest()
    m.numRests = 2
    expect(m.duration.quarterLength.toNumber()).toBe(8)
    m.numRests = 5
    expect(m.duration.quarterLength.toNumber()).toBe(20)
  })

  it('toElement → <multi-rest>N</multi-rest>', () => {
    const m = new MultiMeasureRest()
    m.numRests = 3
    expect(renderToXmlFragment(m.toElement())).toBe('<multi-rest>3</multi-rest>')
  })
})
