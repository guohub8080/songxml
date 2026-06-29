import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import {
  Trill, Mordent, InvertedMordent, Turn, InvertedTurn,
  Tremolo, ArpeggioMark, Fermata, RehearsalMark, TextExpression, Schleifer, Shake,
} from '@engine/expressions'

describe('Ornament (ornaments 标签)', () => {
  it('Trill → <trill-mark />', () => {
    expect(renderToXmlFragment(new Trill().toElement()))
      .toBe('<trill-mark placement="above" />')
  })
  it('Mordent → <mordent />', () => {
    expect(renderToXmlFragment(new Mordent().toElement()))
      .toBe('<mordent placement="above" />')
  })
  it('InvertedMordent → <inverted-mordent />', () => {
    expect(renderToXmlFragment(new InvertedMordent().toElement()))
      .toBe('<inverted-mordent placement="above" />')
  })
  it('Turn → <turn />', () => {
    expect(renderToXmlFragment(new Turn().toElement()))
      .toBe('<turn placement="above" />')
  })
  it('InvertedTurn → <inverted-turn />', () => {
    expect(renderToXmlFragment(new InvertedTurn().toElement()))
      .toBe('<inverted-turn placement="above" />')
  })
  it('Schleifer → <schleifer />', () => {
    expect(renderToXmlFragment(new Schleifer().toElement()))
      .toBe('<schleifer />')
  })
  it('Shake → <shake />', () => {
    expect(renderToXmlFragment(new Shake().toElement()))
      .toBe('<shake placement="above" />')
  })
})

describe('其他 Expression', () => {
  it('Tremolo → <tremolo>3</tremolo>', () => {
    expect(renderToXmlFragment(new Tremolo().toElement()))
      .toBe('<tremolo type="single">3</tremolo>')
  })
  it('ArpeggioMark → <arpeggiate />', () => {
    expect(renderToXmlFragment(new ArpeggioMark().toElement()))
      .toBe('<arpeggiate />')
  })
  it('ArpeggioMark up → <arpeggiate direction="up" />', () => {
    const a = new ArpeggioMark()
    a.arpeggioType = 'up'
    expect(renderToXmlFragment(a.toElement()))
      .toBe('<arpeggiate direction="up" />')
  })
  it('Fermata → <fermata type="inverted" />', () => {
    expect(renderToXmlFragment(new Fermata().toElement()))
      .toBe('<fermata type="inverted" />')
  })
  it('RehearsalMark → <rehearsal>A</rehearsal>', () => {
    expect(renderToXmlFragment(new RehearsalMark('A').toElement()))
      .toContain('<rehearsal')
    expect(renderToXmlFragment(new RehearsalMark('A').toElement()))
      .toContain('>A<')
  })
  it('TextExpression → <direction><words>', () => {
    const xml = renderToXmlFragment(new TextExpression('Andante').toElement())
    expect(xml).toContain('<words>Andante</words>')
  })
  it('name 属性', () => {
    expect(new Trill().name).toBe('trill')
    expect(new InvertedTurn().name).toBe('inverted turn')
  })
})
