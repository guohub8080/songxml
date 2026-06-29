import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'

/** 解析 XML 并返回 part。 */
function parsePart(xml: string) {
  const importer = new MusicXmlParser()
  const score = importer.parseXmlText(xml)
  return score.parts[0]
}

const HEAD = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">`
const TAIL = `</part></score-partwise>`

describe('Spanner 导入 — slur 配对', () => {
  const xml = HEAD + `<measure number="1">
    <attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <notations><slur number="1" type="start"/></notations></note>
    <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <notations><slur number="1" type="stop"/></notations></note>
  </measure>` + TAIL

  it('part.spanners 含一个 Slur', () => {
    const part = parsePart(xml)
    const spanners = part.spanners
    expect(spanners).toHaveLength(1)
    expect(spanners[0].constructor.name).toBe('Slur')
  })

  it('Slur 已完成（completeStatus=true，两个跨越元素）', () => {
    const part = parsePart(xml)
    const slur = part.spanners[0]
    expect(slur.completeStatus).toBe(true)
    expect(slur.getSpannedElements()).toHaveLength(2)
    expect(slur.idLocal).toBe('1')
  })

  it('起止音符能反查到该 Slur', () => {
    const part = parsePart(xml)
    const slur = part.spanners[0]
    const [n1, n2] = slur.getSpannedElements()
    expect(n1.getSpannerSites('Slur')).toContain(slur)
    expect(n2.getSpannerSites('Slur')).toContain(slur)
  })
})

describe('Spanner 导入 — wedge (crescendo/diminuendo) 配对', () => {
  const xml = HEAD + `<measure number="1">
    <attributes><divisions>10080</divisions></attributes>
    <direction placement="below"><direction-type><wedge type="crescendo" number="1" spread="0"/></direction-type></direction>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    <direction placement="below"><direction-type><wedge type="stop" number="1"/></direction-type></direction>
    <note><pitch><step>E</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
  </measure>` + TAIL

  it('part.spanners 含一个 Crescendo', () => {
    const part = parsePart(xml)
    const spanners = part.spanners
    expect(spanners).toHaveLength(1)
    expect(spanners[0].constructor.name).toBe('Crescendo')
  })

  it('Crescendo 已完成且有两个跨越元素', () => {
    const part = parsePart(xml)
    const sp = part.spanners[0]
    expect(sp.completeStatus).toBe(true)
    expect(sp.getSpannedElements()).toHaveLength(2)
  })
})

describe('Spanner 导入 — octave-shift (Ottava) 配对', () => {
  const xml = HEAD + `<measure number="1">
    <attributes><divisions>10080</divisions></attributes>
    <direction placement="above"><direction-type><octave-shift type="down" size="8" number="1"/></direction-type></direction>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    <direction placement="above"><direction-type><octave-shift type="stop" size="8" number="1"/></direction-type></direction>
    <note><pitch><step>E</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
  </measure>` + TAIL

  it('part.spanners 含一个 Ottava', () => {
    const part = parsePart(xml)
    const spanners = part.spanners
    expect(spanners).toHaveLength(1)
    expect(spanners[0].constructor.name).toBe('Ottava')
  })

  it('Ottava 已完成且有两个跨越元素', () => {
    const part = parsePart(xml)
    const sp = part.spanners[0]
    expect(sp.completeStatus).toBe(true)
    expect(sp.getSpannedElements()).toHaveLength(2)
  })

  it('MusicXML down(8va) 映射正确（8va = 高八度）', () => {
    const part = parsePart(xml)
    const sp = part.spanners[0] as unknown as { type: string }
    // MusicXML octave-shift type="down" → 参考 type 'up' → '8va'
    expect(sp.type).toBe('8va')
  })
})

describe('Spanner 导入 — ending (RepeatBracket) 配对', () => {
  const xml = HEAD + `<measure number="1">
    <attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>whole</type></note>
    <barline location="right"><ending number="1" type="start">1.</ending></barline>
  </measure>
  <measure number="2">
    <attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>whole</type></note>
    <barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>
  </measure>` + TAIL

  it('part.spanners 含一个 RepeatBracket', () => {
    const part = parsePart(xml)
    const rbs = part.spanners.filter(sp => sp.constructor.name === 'RepeatBracket')
    expect(rbs).toHaveLength(1)
  })

  it('RepeatBracket 已完成', () => {
    const part = parsePart(xml)
    const rb = part.spanners.find(sp => sp.constructor.name === 'RepeatBracket')!
    expect(rb.completeStatus).toBe(true)
    expect(rb.getSpannedElements().length).toBeGreaterThanOrEqual(1)
  })
})
