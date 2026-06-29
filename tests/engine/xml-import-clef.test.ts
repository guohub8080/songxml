import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'

/**
 * MusicXML 导入深度测试：clef 完整属性（sign + line + clef-octave-change）。
 *
 * 对照 xmlToM21.py:6135 xmlToClef:
 * - clefFromString(sign + line, octaveChange) 分发到具体 Clef 子类
 * - clef-octave-change=-1 → Treble8vbClef / Bass8vbClef
 * - clef-octave-change=1 → Treble8vaClef / Bass8vaClef
 * - TAB → TabClef, PERCUSSION → PercussionClef
 * - C clef line 分发：C1=Soprano, C2=MezzoSoprano, C3=Alto, C4=Tenor, C5=CBaritone
 * - F clef line 分发：F3/F5=FBaritone, F4=Bass
 * - G clef line 分发：G1=GSoprano, G2=Treble
 */

const wrapAttrs = (attrs: string) => `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions>${attrs}</attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
  </measure></part>
</score-partwise>`

const getClefClassName = (xml: string): string => {
  const s = new MusicXmlParser().parseXmlText(xml)
  const m = s.parts[0].elements[0] as unknown as { clef?: { constructor: { name: string } } }
  return m.clef?.constructor.name ?? ''
}

describe('MusicXML 导入：clef 完整属性', () => {
  it('G2（默认）→ TrebleClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>G</sign></clef>`))).toBe('TrebleClef')
  })

  it('G2 line=2 → TrebleClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>G</sign><line>2</line></clef>`))).toBe('TrebleClef')
  })

  it('G2 octave-change=-1 → Treble8vbClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>`))).toBe('Treble8vbClef')
  })

  it('G2 octave-change=1 → Treble8vaClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>G</sign><line>2</line><clef-octave-change>1</clef-octave-change></clef>`))).toBe('Treble8vaClef')
  })

  it('C3 → AltoClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>C</sign><line>3</line></clef>`))).toBe('AltoClef')
  })

  it('C4 → TenorClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>C</sign><line>4</line></clef>`))).toBe('TenorClef')
  })

  it('F4（默认）→ BassClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>F</sign></clef>`))).toBe('BassClef')
  })

  it('F4 octave-change=-1 → Bass8vbClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>F</sign><line>4</line><clef-octave-change>-1</clef-octave-change></clef>`))).toBe('Bass8vbClef')
  })

  it('F4 octave-change=1 → Bass8vaClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>F</sign><line>4</line><clef-octave-change>1</clef-octave-change></clef>`))).toBe('Bass8vaClef')
  })

  it('TAB → TabClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>TAB</sign></clef>`))).toBe('TabClef')
  })

  it('PERCUSSION → PercussionClef', () => {
    expect(getClefClassName(wrapAttrs(`<clef><sign>percussion</sign></clef>`))).toBe('PercussionClef')
  })
})
