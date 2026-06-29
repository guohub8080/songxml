import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { Pitch } from '@engine/pitch/Pitch'
import { Duration } from '@engine/duration/Duration'
import { Fraction } from '@engine/common/Fraction'

describe('Pitch', () => {
  it('基本音 C4', () => {
    expect(renderToXmlFragment(new Pitch({ step: 'C', octave: 4 }).toElement()))
      .toBe('<pitch><step>C</step><octave>4</octave></pitch>')
  })

  it('升号 D#5 → alter 数字', () => {
    expect(renderToXmlFragment(new Pitch({ step: 'D', alter: 1, octave: 5 }).toElement()))
      .toBe('<pitch><step>D</step><alter>1</alter><octave>5</octave></pitch>')
  })

  it('alter=0 视为自然，不输出 alter', () => {
    expect(renderToXmlFragment(new Pitch({ step: 'E', alter: 0, octave: 4 }).toElement()))
      .toBe('<pitch><step>E</step><octave>4</octave></pitch>')
  })
})

describe('Duration', () => {
  it('四分 → duration=10080, type=quarter', () => {
    const d = new Duration(1)
    expect(d.divisions).toBe(10080)
    expect(renderToXmlFragment(d.notationChildren())).toBe('<type>quarter</type>')
  })

  it('附点四分 (1.5)', () => {
    const d = new Duration(1.5)
    const td = d.resolveTypeDots()
    expect(td).toEqual({ type: 'quarter', dots: 1 })
    expect(d.divisions).toBe(15120)
  })

  it('三连八分 [1,3] → ql=1/3, divisions=3360, type=eighth, time-modification 3:2', () => {
    const d = new Duration([1, 3])
    expect(d.divisions).toBe(3360)
    expect(d.resolveTuplet()).toEqual({ actualNotes: 3, normalNotes: 2 })
    expect(renderToXmlFragment(d.notationChildren()))
      .toBe('<type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes><normal-type>eighth</normal-type></time-modification>')
  })

  it('三连四分 [2,3] → ql=2/3, divisions=6720, type=quarter, time-modification 3:2', () => {
    const d = new Duration([2, 3])
    expect(d.divisions).toBe(6720)
    expect(d.resolveTuplet()).toEqual({ actualNotes: 3, normalNotes: 2 })
    expect(renderToXmlFragment(d.notationChildren()))
      .toBe('<type>quarter</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes><normal-type>quarter</normal-type></time-modification>')
  })
})

describe('Fraction', () => {
  it('自动约分', () => {
    const f = new Fraction(2, 4)
    expect(f.num).toBe(1)
    expect(f.den).toBe(2)
  })

  it('分数加法保持精确', () => {
    expect(new Fraction(1, 3).add(new Fraction(1, 6)).toString()).toBe('1/2')
  })

  it('符号规约：分母恒正', () => {
    const f = new Fraction(1, -3)
    expect(f.num).toBe(-1)
    expect(f.den).toBe(3)
  })
})
