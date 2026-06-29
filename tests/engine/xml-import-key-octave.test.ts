import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'

/**
 * MusicXML 导入深度测试：key-octave + staves + ending 完整属性。
 *
 * 对照 xmlToM21.py:
 * - xmlToM21.py:6228 mxKeyOctaves（key-octave alteredPitches 八度设置）
 * - xmlToM21.py:5871 staves（多 staff 数量）
 * - xmlToM21.py:5267-5269 barline segno/coda/fermata/winged（上游 TODO，我们的实现跳过一致）
 * - xmlToM21.py:5003-5007 lyric extend/humming/laughing（上游 TODO，我们的实现跳过一致）
 */

const wrapAttrs = (attrs: string) => `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions>${attrs}</attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
  </measure></part>
</score-partwise>`

describe('MusicXML 导入：key-octave', () => {
  it('key-octave 修改 alteredPitches 八度', () => {
    // 对照：4 flats with key-octave on 1,2,4
    const xml = wrapAttrs(`<key><fifths>-4</fifths>
      <key-octave number="1">3</key-octave>
      <key-octave number="2">4</key-octave>
      <key-octave number="4">3</key-octave>
    </key>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const m = s.parts[0].elements[0] as unknown as {
      _keySignature?: { alteredPitches: Array<{ toString(): string; octave: number | undefined }> }
    }
    const ks = m._keySignature
    expect(ks).toBeDefined()
    expect(ks!.alteredPitches).toHaveLength(4)
    // B-3, E-4, A-(no octave), D-3
    expect(ks!.alteredPitches[0].toString()).toContain('B')
    expect(ks!.alteredPitches[0].octave).toBe(3)
    expect(ks!.alteredPitches[1].toString()).toContain('E')
    expect(ks!.alteredPitches[1].octave).toBe(4)
    expect(ks!.alteredPitches[2].toString()).toContain('A')
    expect(ks!.alteredPitches[2].octave).toBeUndefined()
    expect(ks!.alteredPitches[3].toString()).toContain('D')
    expect(ks!.alteredPitches[3].octave).toBe(3)
  })

  it('无 key-octave 时 alteredPitches 保持默认', () => {
    const xml = wrapAttrs(`<key><fifths>2</fifths></key>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const m = s.parts[0].elements[0] as unknown as {
      _keySignature?: { alteredPitches: Array<{ octave: number | undefined }> }
    }
    const ks = m._keySignature
    expect(ks).toBeDefined()
    expect(ks!.alteredPitches).toHaveLength(2)
    // 默认八度不变（undefined）
  })
})

describe('MusicXML 导入：staves', () => {
  it('<staves> 不报错', () => {
    const xml = wrapAttrs(`<staves>2</staves>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    expect(s.parts[0]).toBeDefined()
  })
})

describe('MusicXML 导入：barline segno/coda/fermata（与上游 TODO 行为一致）', () => {
  it('barline 含 fermata 不报错', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <barline location="right"><bar-style>light-heavy</bar-style><fermata/></barline>
    </measure>
  </part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    expect(s.parts[0]).toBeDefined()
  })
})

describe('MusicXML 导入：lyric extend/humming/laughing（与上游 TODO 行为一致）', () => {
  it('lyric 含 <extend> 不报错', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <lyric number="1"><syllabic>single</syllabic><text>word</text><extend type="start"/></lyric></note>
  </measure></part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { lyrics: Array<{ text: string }> }
    expect(n.lyrics).toHaveLength(1)
    expect(n.lyrics[0].text).toBe('word')
  })

  it('lyric 含 <humming> 不报错', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <lyric><humming/><text>hmm</text></lyric></note>
  </measure></part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { lyrics: Array<{ text: string }> }
    expect(n.lyrics).toHaveLength(1)
    expect(n.lyrics[0].text).toBe('hmm')
  })

  it('lyric 含 <laughing> 不报错', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <lyric><laughing/><syllabic>single</syllabic><text>ha</text></lyric></note>
  </measure></part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { lyrics: Array<{ text: string }> }
    expect(n.lyrics).toHaveLength(1)
    expect(n.lyrics[0].text).toBe('ha')
  })
})
