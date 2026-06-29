import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { Note } from '@engine/note/Note'
import { Staccato, Accent, Tenuto, UpBow, Fingering } from '@engine/articulations'
import { Trill, Mordent, Turn, Fermata } from '@engine/expressions'

describe('Note.buildNotations 接入 articulations/expressions', () => {
  it('单个 articulation → <notations><articulations><accent /></articulations></notations>', () => {
    const n = new Note('C4', { duration: 1 })
    n.addArticulation(new Accent())
    const xml = renderToXmlFragment(n.toElement())
    expect(xml).toContain('<notations><articulations><accent /></articulations></notations>')
  })

  it('Staccato', () => {
    const n = new Note('C4', { duration: 1 })
    n.addArticulation(new Staccato())
    const xml = renderToXmlFragment(n.toElement())
    expect(xml).toContain('<articulations><staccato /></articulations>')
  })

  it('Tenuto', () => {
    const n = new Note('C4', { duration: 1 })
    n.addArticulation(new Tenuto())
    const xml = renderToXmlFragment(n.toElement())
    expect(xml).toContain('<articulations><tenuto /></articulations>')
  })

  it('TechnicalIndication (UpBow) → <technical><up-bow /></technical>', () => {
    const n = new Note('C4', { duration: 1 })
    n.addArticulation(new UpBow())
    const xml = renderToXmlFragment(n.toElement())
    expect(xml).toContain('<technical><up-bow /></technical>')
  })

  it('多个 articulation 混合 (Accent + UpBow) → articulations + technical 分容器', () => {
    const n = new Note('C4', { duration: 1 })
    n.addArticulation(new Accent())
    n.addArticulation(new UpBow())
    const xml = renderToXmlFragment(n.toElement())
    expect(xml).toContain('<articulations><accent /></articulations>')
    expect(xml).toContain('<technical><up-bow /></technical>')
  })

  it('Ornament (Trill) → <ornaments><trill-mark placement="above" /></ornaments>', () => {
    const n = new Note('C4', { duration: 1 })
    n.addExpression(new Trill())
    const xml = renderToXmlFragment(n.toElement())
    expect(xml).toContain('<ornaments><trill-mark placement="above" /></ornaments>')
  })

  it('Mordent + Turn 同在 ornaments 容器', () => {
    const n = new Note('C4', { duration: 1 })
    n.addExpression(new Mordent())
    n.addExpression(new Turn())
    const xml = renderToXmlFragment(n.toElement())
    expect(xml).toContain('<ornaments><mordent placement="above" /><turn placement="above" /></ornaments>')
  })

  it('Fermata (非 Ornament) → 直接进 notations（不在 ornaments 容器）', () => {
    const n = new Note('C4', { duration: 1 })
    n.addExpression(new Fermata())
    const xml = renderToXmlFragment(n.toElement())
    expect(xml).toContain('<fermata type="inverted" />')
    expect(xml).not.toContain('<ornaments>')
  })

  it('tie + articulation + ornament 同时存在', () => {
    const n = new Note('C4', { duration: 1, tie: 'start' })
    n.addArticulation(new Accent())
    n.addExpression(new Trill())
    const xml = renderToXmlFragment(n.toElement())
    expect(xml).toContain('<tied type="start" />')
    expect(xml).toContain('<articulations><accent /></articulations>')
    expect(xml).toContain('<ornaments>')
  })
})
