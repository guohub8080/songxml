import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { Dynamic, dynamicStrFromDecimal, DynamicException } from '@engine/dynamics/Dynamic'

describe('Dynamic', () => {
  it('pp → <dynamics default-x="-36" default-y="-80"><pp /></dynamics> + <sound dynamics>', () => {
    const xml = renderToXmlFragment(new Dynamic('pp').toElement())
    expect(xml).toContain('<dynamics default-x="-36" default-y="-80"><pp /></dynamics>')
    // py: dynamicStrToScalar: pp = 0.25，int(0.25 * 127) = 31（对齐 Python int() 截断）
    expect(xml).toContain('<sound dynamics="31" />')
    // placement 默认不输出（：用户未指定时无 placement 属性）
    expect(xml).toContain('<direction>')
  })

  it('f 的 longName/englishName', () => {
    const d = new Dynamic('f')
    expect(d.longName).toBe('forte')
    expect(d.englishName).toBe('loud')
  })

  it('volumeScalar 默认值（对照 dynamicStrToScalar）', () => {
    expect(new Dynamic('pp').volumeScalar).toBe(0.25)
    expect(new Dynamic('fff').volumeScalar).toBe(0.9)
    expect(new Dynamic('mf').volumeScalar).toBe(0.55)
    expect(new Dynamic('f').volumeScalar).toBe(0.7)
    expect(new Dynamic('custom').volumeScalar).toBe(0.5)  // 未知 → 默认 0.5
  })

  it('数字构造（0-1 → 反查符号，对照 dynamicStrFromDecimal）', () => {
    const d = new Dynamic(0.25)
    expect(d.value).toBe('pp')
    expect(d.volumeScalar).toBe(0.25)
  })

  it('volumeScalar setter 覆盖默认', () => {
    const d = new Dynamic('mf')
    expect(d.volumeScalar).toBe(0.55)
    d.volumeScalar = 0.1
    expect(d.volumeScalar).toBe(0.1)
    expect(d.value).toBe('mf')  // value 不变
  })

  it('volumeScalar setter 拒绝越界值（抛 DynamicException）', () => {
    const d = new Dynamic('mf')
    expect(() => { d.volumeScalar = 1.5 }).toThrow(DynamicException)
    expect(() => { d.volumeScalar = -0.1 }).toThrow(DynamicException)
  })

  it('sf 去首归一（sf → f 的标量）', () => {
    // 对照 dynamics.py:286 sf 归一为 f
    expect(new Dynamic('sf').volumeScalar).toBe(0.85)
  })

  it('自定义 placement=above', () => {
    const xml = renderToXmlFragment(new Dynamic('mf', { placement: 'above' }).toElement())
    expect(xml).toContain('placement="above"')
  })

  it('未知力度符号 → <other-dynamics>rfz</other-dynamics>', () => {
    const xml = renderToXmlFragment(new Dynamic('rfzcustom').toElement())
    expect(xml).toContain('<other-dynamics>rfzcustom</other-dynamics>')
  })

  it('标准力度 rfz → <rfz />', () => {
    const xml = renderToXmlFragment(new Dynamic('rfz').toElement())
    expect(xml).toContain('<rfz />')
  })
})

describe('dynamicStrFromDecimal', () => {
  it('对照阈值', () => {
    expect(dynamicStrFromDecimal(0)).toBe('n')
    expect(dynamicStrFromDecimal(0.15)).toBe('ppp')
    expect(dynamicStrFromDecimal(0.25)).toBe('pp')
    expect(dynamicStrFromDecimal(1)).toBe('fff')
  })
})

