import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import {
  Clef, TrebleClef, BassClef, AltoClef,
  Treble8vbClef, PercussionClef, TenorClef, MezzoSopranoClef, TabClef,
} from '@engine/clef/Clef'
import { KeySignature, Key } from '@engine/key/KeySignature'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'

describe('Clef', () => {
  it('TrebleClef → G on line 2', () => {
    expect(renderToXmlFragment(new TrebleClef().toElement()))
      .toBe('<clef><sign>G</sign><line>2</line></clef>')
  })
  it('BassClef → F on line 4', () => {
    expect(renderToXmlFragment(new BassClef().toElement()))
      .toBe('<clef><sign>F</sign><line>4</line></clef>')
  })
  it('AltoClef → C on line 3', () => {
    expect(renderToXmlFragment(new AltoClef().toElement()))
      .toBe('<clef><sign>C</sign><line>3</line></clef>')
  })
  it('Treble8vbClef → octaveChange=-1', () => {
    expect(renderToXmlFragment(new Treble8vbClef().toElement()))
      .toBe('<clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>')
  })
  it('PercussionClef → 无 line', () => {
    expect(renderToXmlFragment(new PercussionClef().toElement()))
      .toBe('<clef><sign>percussion</sign></clef>')
  })
  it('TenorClef → C on line 4', () => {
    expect(renderToXmlFragment(new TenorClef().toElement()))
      .toBe('<clef><sign>C</sign><line>4</line></clef>')
  })
  it('MezzoSopranoClef → C on line 2', () => {
    expect(renderToXmlFragment(new MezzoSopranoClef().toElement()))
      .toBe('<clef><sign>C</sign><line>2</line></clef>')
  })
  it('TabClef → TAB on line 5', () => {
    expect(renderToXmlFragment(new TabClef().toElement()))
      .toBe('<clef><sign>TAB</sign><line>5</line></clef>')
  })
  it('基类 Clef (无 sign/line) → 空 clef', () => {
    expect(renderToXmlFragment(new Clef().toElement()))
      .toBe('<clef />')
  })
})
