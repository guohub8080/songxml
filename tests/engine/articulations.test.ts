import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import {
  Staccato, Staccatissimo, Tenuto, Accent, StrongAccent,
  Stress, Unstress, Caesura, Scoop, Doit, Falloff, BreathMark, DetachedLegato,
  UpBow, DownBow, SnapPizzicato, Harmonic, Fingering, FrettedPluck,
  DoubleTongue, Stopped, OrganHeel, HarpFingerNails, HandbellIndication,
} from '@engine/articulations'

describe('Articulation (articulations 标签)', () => {
  it('Staccato → <staccato />', () => {
    expect(renderToXmlFragment(new Staccato().toElement()))
      .toBe('<staccato />')
  })
  it('Accent → <accent />', () => {
    expect(renderToXmlFragment(new Accent().toElement()))
      .toBe('<accent />')
  })
  it('Tenuto', () => {
    expect(renderToXmlFragment(new Tenuto().toElement()))
      .toBe('<tenuto />')
  })
  it('StrongAccent', () => {
    expect(renderToXmlFragment(new StrongAccent().toElement()))
      .toBe('<strong-accent type="up" />')
  })
  it('Staccatissimo', () => {
    expect(renderToXmlFragment(new Staccatissimo().toElement()))
      .toBe('<staccatissimo />')
  })
  it('name 属性', () => {
    expect(new Staccato().name).toBe('staccato')
    expect(new StrongAccent().name).toBe('strong-accent')
  })
  it('volumeShift', () => {
    expect(new Accent().volumeShift).toBe(0.1)
    expect(new StrongAccent().volumeShift).toBe(0.15)
  })
  it('lengthShift', () => {
    expect(new Staccato().lengthShift).toBe(0.7)
    expect(new Tenuto().lengthShift).toBe(1.1)
  })
  it('Scoop/Doit/Falloff', () => {
    expect(renderToXmlFragment(new Scoop().toElement())).toContain('<scoop')
    expect(renderToXmlFragment(new Doit().toElement())).toContain('<doit')
    expect(renderToXmlFragment(new Falloff().toElement())).toContain('<falloff')
  })
})

describe('TechnicalIndication (technical 标签)', () => {
  it('UpBow → <up-bow />', () => {
    expect(renderToXmlFragment(new UpBow().toElement()))
      .toBe('<up-bow />')
  })
  it('DownBow', () => {
    expect(renderToXmlFragment(new DownBow().toElement()))
      .toBe('<down-bow />')
  })
  it('SnapPizzicato', () => {
    expect(renderToXmlFragment(new SnapPizzicato().toElement()))
      .toBe('<snap-pizzicato />')
  })
  it('Harmonic', () => {
    expect(renderToXmlFragment(new Harmonic().toElement()))
      .toBe('<harmonic />')
  })
  it('Fingering', () => {
    expect(renderToXmlFragment(new Fingering().toElement()))
      .toContain('alternate="no"')
  })
  it('DoubleTongue', () => {
    expect(renderToXmlFragment(new DoubleTongue().toElement()))
      .toBe('<double-tongue />')
  })
  it('Stopped', () => {
    expect(renderToXmlFragment(new Stopped().toElement()))
      .toBe('<stopped />')
  })
  it('OrganHeel', () => {
    expect(renderToXmlFragment(new OrganHeel().toElement()))
      .toBe('<heel />')
  })
})
