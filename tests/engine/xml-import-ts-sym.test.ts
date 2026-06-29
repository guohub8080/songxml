import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'

/**
 * MusicXML 导入深度测试：拍号 symbol + direction offset + combined meter。
 *
 * 对照 xmlToM21.py:
 * - xmlToM21.py:5979 xmlToTimeSignature（symbol/combined/senza-misura）
 * - xmlToM21.py:3692 xmlToOffset（direction <offset>）
 */

const wrapWithAttrs = (attrsInner: string, inner: string) => `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions>${attrsInner}</attributes>
    ${inner}
  </measure></part>
</score-partwise>`

describe('MusicXML 导入：拍号 symbol 属性', () => {
  it('symbol="common" → TimeSignature.symbol', () => {
    const xml = wrapWithAttrs(`<time symbol="common"><beats>4</beats><beat-type>4</beat-type></time>`,
      `<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const m = s.parts[0].elements[0] as unknown as { timeSignature?: { symbol: string } }
    expect(m.timeSignature).toBeDefined()
    expect(m.timeSignature!.symbol).toBe('common')
  })

  it('symbol="cut" → TimeSignature.symbol', () => {
    const xml = wrapWithAttrs(`<time symbol="cut"><beats>2</beats><beat-type>2</beat-type></time>`,
      `<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const m = s.parts[0].elements[0] as unknown as { timeSignature?: { symbol: string } }
    expect(m.timeSignature!.symbol).toBe('cut')
  })

  it('复合拍号 3/8+4/4', () => {
    const xml = wrapWithAttrs(`<time><beats>3</beats><beat-type>8</beat-type><beats>4</beats><beat-type>4</beat-type></time>`,
      `<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const m = s.parts[0].elements[0] as unknown as { timeSignature?: { beats: number; beatType: number } }
    expect(m.timeSignature).toBeDefined()
  })

  it('additive 拍号 3+2/8', () => {
    const xml = wrapWithAttrs(`<time><beats>3+2</beats><beat-type>8</beat-type></time>`,
      `<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const m = s.parts[0].elements[0] as unknown as { timeSignature?: { beats: number; beatType: number } }
    expect(m.timeSignature).toBeDefined()
  })
})

describe('MusicXML 导入：direction <offset>', () => {
  it('<direction> 含 <offset> 偏移', () => {
    const xml = wrapWithAttrs(``,
      `<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <direction><direction-type><words>rit.</words></direction-type><offset>5040</offset></direction>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const te = [...s.recurse()].find(e => e.classes.includes('TextExpression')) as unknown as { offset: number } | undefined
    // offset 5040 / 10080 = 0.5, 加 measureOffset 1.0 = 1.5
    expect(te).toBeDefined()
    expect(te!.offset).toBe(1.5)
  })

  it('<direction> 无 <offset> 默认在 measureOffset', () => {
    const xml = wrapWithAttrs(``,
      `<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <direction><direction-type><words>rit.</words></direction-type></direction>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const te = [...s.recurse()].find(e => e.classes.includes('TextExpression')) as unknown as { offset: number } | undefined
    expect(te).toBeDefined()
    expect(te!.offset).toBe(1.0)
  })
})

describe('MusicXML 导入：note print-style', () => {
  it('note default-x/y → style.absoluteX/Y', () => {
    const xml = wrapWithAttrs(``,
      `<note default-x="20" default-y="-30"><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { style?: { absoluteX: number; absoluteY: number } }
    expect(n.style).toBeDefined()
    expect(n.style!.absoluteX).toBe(20)
    expect(n.style!.absoluteY).toBe(-30)
  })

  it('note color → style.color', () => {
    const xml = wrapWithAttrs(``,
      `<note color="#FF0000"><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { style?: { color: string } }
    expect(n.style!.color).toBe('#FF0000')
  })

  it('note print-object="no" → style.hideObjectOnPrint', () => {
    const xml = wrapWithAttrs(``,
      `<note print-object="no"><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { style?: { hideObjectOnPrint: boolean } }
    expect(n.style!.hideObjectOnPrint).toBe(true)
  })
})
