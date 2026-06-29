import { describe, it, expect } from 'vitest'
import {
  Style, NoteStyle, TextStyle, TextStylePlacement,
  BezierStyle, LineStyle, StreamStyle, BeamStyle,
  StyleMixin, TextFormatException, T_Enclosure,
} from '@engine/style'

describe('Style', () => {
  it('默认值', () => {
    const s = new Style()
    expect(s.units).toBe('tenths')
    expect(s.hideObjectOnPrint).toBe(false)
    expect(s.absoluteX).toBeUndefined()
  })

  it('absoluteX 设置', () => {
    const s = new Style()
    s.absoluteX = 20.4
    expect(s.absoluteX).toBe(20.4)
  })

  it('absoluteY = above → 10', () => {
    const s = new Style()
    s.absoluteY = 'above'
    expect(s.absoluteY).toBe(10)
  })

  it('absoluteY = below → -70', () => {
    const s = new Style()
    s.absoluteY = 'below'
    expect(s.absoluteY).toBe(-70)
  })

  it('absoluteY = 数值', () => {
    const s = new Style()
    s.absoluteY = 30
    expect(s.absoluteY).toBe(30)
  })

  it('enclosure 设置', () => {
    const s = new Style()
    s.enclosure = 'rectangle'
    expect(s.enclosure).toBe('rectangle')
  })

  it('enclosure = octagon', () => {
    const s = new Style()
    s.enclosure = 'octagon'
    expect(s.enclosure).toBe('octagon')
  })

  it('enclosure 非法值抛错', () => {
    const s = new Style()
    expect(() => { s.enclosure = 'parabola' }).toThrow(TextFormatException)
  })

  it('color', () => {
    const s = new Style()
    s.color = '#FF0000'
    expect(s.color).toBe('#FF0000')
  })
})

describe('TextStyle', () => {
  it('fontFamily 默认空数组', () => {
    const ts = new TextStyle()
    expect(ts.fontFamily).toEqual([])
  })

  it('fontFamily 字符串→数组', () => {
    const ts = new TextStyle()
    ts.fontFamily = 'Helvetica, sans-serif'
    expect(ts.fontFamily).toEqual(['Helvetica', 'sans-serif'])
  })

  it('fontSize', () => {
    const ts = new TextStyle()
    ts.fontSize = 20
    expect(ts.fontSize).toBe(20)
  })

  it('fontStyle', () => {
    const ts = new TextStyle()
    ts.fontStyle = 'italic'
    expect(ts.fontStyle).toBe('italic')
  })

  it('fontStyle 非法抛错', () => {
    const ts = new TextStyle()
    expect(() => { ts.fontStyle = 'hello' }).toThrow(TextFormatException)
  })

  it('fontWeight', () => {
    const ts = new TextStyle()
    ts.fontWeight = 'bold'
    expect(ts.fontWeight).toBe('bold')
  })

  it('justify', () => {
    const ts = new TextStyle()
    ts.justify = 'center'
    expect(ts.justify).toBe('center')
  })

  it('alignHorizontal', () => {
    const ts = new TextStyle()
    ts.alignHorizontal = 'right'
    expect(ts.alignHorizontal).toBe('right')
  })

  it('alignVertical', () => {
    const ts = new TextStyle()
    ts.alignVertical = 'top'
    expect(ts.alignVertical).toBe('top')
  })

  it('letterSpacing', () => {
    const ts = new TextStyle()
    ts.letterSpacing = 20
    expect(ts.letterSpacing).toBe(20)
  })

  it('letterSpacing = normal', () => {
    const ts = new TextStyle()
    ts.letterSpacing = 'normal'
    expect(ts.letterSpacing).toBe('normal')
  })
})

describe('Style 子类', () => {
  it('NoteStyle 有 stemStyle/accidentalStyle/noteSize', () => {
    const ns = new NoteStyle()
    expect(ns.stemStyle).toBeUndefined()
    expect(ns.noteSize).toBeUndefined()
  })

  it('TextStylePlacement 有 placement', () => {
    const tsp = new TextStylePlacement()
    tsp.placement = 'above'
    expect(tsp.placement).toBe('above')
  })

  it('BezierStyle 有 bezierOffset', () => {
    const bs = new BezierStyle()
    bs.bezierOffset = 5
    expect(bs.bezierOffset).toBe(5)
  })

  it('LineStyle 有 lineShape/lineType', () => {
    const ls = new LineStyle()
    ls.lineShape = 'curved'
    ls.lineType = 'dashed'
    expect(ls.lineShape).toBe('curved')
    expect(ls.lineType).toBe('dashed')
  })

  it('StreamStyle 默认值', () => {
    const ss = new StreamStyle()
    expect(ss.printPartName).toBe(true)
    expect(ss.measureNumbering).toBeUndefined()
  })

  it('BeamStyle 有 fan', () => {
    const bs = new BeamStyle()
    bs.fan = 'all'
    expect(bs.fan).toBe('all')
  })
})

describe('StyleMixin', () => {
  it('hasStyleInformation 初始 false', () => {
    const m = new StyleMixin()
    expect(m.hasStyleInformation).toBe(false)
  })

  it('访问 style 后创建', () => {
    const m = new StyleMixin()
    const s = m.style
    expect(m.hasStyleInformation).toBe(true)
    expect(s).toBeInstanceOf(Style)
  })

  it('hasEditorialInformation 初始 false', () => {
    const m = new StyleMixin()
    expect(m.hasEditorialInformation).toBe(false)
  })
})
