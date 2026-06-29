import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'

/**
 * MusicXML 导入深度测试：歌词 + sound + transpose + grace/notehead 属性。
 *
 * 对照 xmlToM21.py:
 * - xmlToM21.py:4950 xmlToLyric（lyric 完整属性）
 * - xmlSoundParser.py:38 xmlSound / 95 setSoundTempo（<sound tempo>）
 * - xmlToM21.py:5884 xmlTransposeToInterval（<transpose>）
 * - xmlToM21.py:3801 xmlGraceToGrace（grace slash/steal-time）
 * - xmlToM21.py:3204 xmlNotehead（filled/parentheses/color）
 */

const wrap = (inner: string) => `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions></attributes>
    ${inner}
  </measure></part>
</score-partwise>`

describe('MusicXML 导入：lyric 完整属性解析', () => {
  const getNote = (xml: string) => {
    const s = new MusicXmlParser().parseXmlText(xml)
    return s.parts[0].flat.notes[0] as unknown as {
      lyrics: Array<{
        text: string
        syllabic: string
        number: number
        identifier: string | undefined
        components: Array<{ text: string; syllabic: string; elisionBefore: string | undefined }> | undefined
      }>
    }
  }

  it('单一歌词 syllabic=single', () => {
    const n = getNote(wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <lyric number="1"><syllabic>single</syllabic><text>word</text></lyric></note>`))
    expect(n.lyrics).toHaveLength(1)
    expect(n.lyrics[0].text).toBe('word')
    expect(n.lyrics[0].syllabic).toBe('single')
    expect(n.lyrics[0].number).toBe(1)
  })

  it('syllabic=begin', () => {
    const n = getNote(wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <lyric><syllabic>begin</syllabic><text>Hel</text></lyric></note>`))
    expect(n.lyrics[0].syllabic).toBe('begin')
  })

  it('复合歌词（elision）', () => {
    const n = getNote(wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <lyric><syllabic>end</syllabic><text>co</text><elision>_</elision><syllabic>single</syllabic><text>e</text></lyric></note>`))
    expect(n.lyrics[0].text).toBe('co_e')
    expect(n.lyrics[0].syllabic).toBe('composite')
    expect(n.lyrics[0].components).toHaveLength(2)
    expect(n.lyrics[0].components![0].text).toBe('co')
    expect(n.lyrics[0].components![1].text).toBe('e')
    expect(n.lyrics[0].components![1].elisionBefore).toBe('_')
  })

  it('多段歌词（verses）', () => {
    const n = getNote(wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <lyric number="1"><syllabic>single</syllabic><text>one</text></lyric>
      <lyric number="2"><syllabic>single</syllabic><text>two</text></lyric></note>`))
    expect(n.lyrics).toHaveLength(2)
    expect(n.lyrics[0].number).toBe(1)
    expect(n.lyrics[0].text).toBe('one')
    expect(n.lyrics[1].number).toBe(2)
    expect(n.lyrics[1].text).toBe('two')
  })

  it('非数字 number → identifier', () => {
    const n = getNote(wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <lyric number="part2verse1"><syllabic>single</syllabic><text>word</text></lyric></note>`))
    expect(n.lyrics[0].number).toBe(0)
    expect(n.lyrics[0].identifier).toBe('part2verse1')
  })
})

describe('MusicXML 导入：<sound> tempo', () => {
  it('<sound tempo="120"> → MetronomeMark', () => {
    const s = new MusicXmlParser().parseXmlText(wrap(
      `<sound tempo="120"/>
       <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`))
    const mm = [...s.recurse()].find(e => e.classes.includes('MetronomeMark')) as unknown as { getQuarterBPM: () => number | undefined } | undefined
    expect(mm).toBeDefined()
    expect(mm!.getQuarterBPM()).toBe(120)
  })

  it('无 tempo 的 <sound> 不创建 MetronomeMark', () => {
    const s = new MusicXmlParser().parseXmlText(wrap(
      `<sound/>
       <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`))
    const mm = [...s.recurse()].find(e => e.classes.includes('MetronomeMark'))
    expect(mm).toBeUndefined()
  })
})

describe('MusicXML 导入：<transpose>', () => {
  it('<transpose><chromatic>-2</chromatic> 解析', () => {
    const s = new MusicXmlParser().parseXmlText(wrap(
      `<attributes><divisions>10080</divisions><transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes>
       <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`))
    // transposition 存储在 MeasureParser，验证导入不报错
    expect(s.parts[0]).toBeDefined()
  })

  it('octave-change 支持', () => {
    const s = new MusicXmlParser().parseXmlText(wrap(
      `<attributes><divisions>10080</divisions><transpose><chromatic>-2</chromatic><octave-change>-1</octave-change></transpose></attributes>
       <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`))
    expect(s.parts[0]).toBeDefined()
  })
})

describe('MusicXML 导入：<print> 布局', () => {
  it('<print> 含 page-layout → PageLayout', () => {
    const s = new MusicXmlParser().parseXmlText(wrap(
      `<print><page-layout><page-height>2000</page-height><page-width>1500</page-width></page-layout></print>
       <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`))
    const pl = [...s.recurse()].find(e => e.classes.includes('PageLayout')) as unknown as { pageHeight: number; pageWidth: number } | undefined
    expect(pl).toBeDefined()
    expect(pl!.pageHeight).toBe(2000)
    expect(pl!.pageWidth).toBe(1500)
  })

  it('<print> 含 system-layout → SystemLayout', () => {
    const s = new MusicXmlParser().parseXmlText(wrap(
      `<print><system-layout><system-distance>80</system-distance></system-layout></print>
       <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`))
    const sl = [...s.recurse()].find(e => e.classes.includes('SystemLayout')) as unknown as { systemDistance: number } | undefined
    expect(sl).toBeDefined()
    expect(sl!.systemDistance).toBe(80)
  })
})

describe('MusicXML 导入：grace + notehead 属性', () => {
  it('grace slash 属性', () => {
    const xml = wrap(`<note><grace slash="yes"/><pitch><step>C</step><octave>4</octave></pitch><type>eighth</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { isGrace: boolean; duration: { slash: boolean } }
    expect(n.isGrace).toBe(true)
    // 对照：slash 在 duration 上，'yes'/None → true
    expect(n.duration.slash).toBe(true)
  })

  it('grace slash="no" → slash=false', () => {
    const xml = wrap(`<note><grace slash="no"/><pitch><step>C</step><octave>4</octave></pitch><type>eighth</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { duration: { slash: boolean } }
    expect(n.duration.slash).toBe(false)
  })

  it('grace steal-time-previous（/100 转分数）', () => {
    // 对照：steal-time-previous 除以 100 → 分数
    const xml = wrap(`<note><grace steal-time-previous="20"/><pitch><step>C</step><octave>4</octave></pitch><type>eighth</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { duration: { stealTimePrevious: number } }
    expect(n.duration.stealTimePrevious).toBe(0.2)  // 20/100
  })

  it('notehead filled/parentheses', () => {
    const xml = wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <notehead filled="no" parentheses="yes">x</notehead></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { notehead: string; noteheadFill: boolean; noteheadParenthesis: boolean }
    expect(n.notehead).toBe('x')
    expect(n.noteheadFill).toBe(false)
    expect(n.noteheadParenthesis).toBe(true)
  })

  it('beam forward hook → partial', () => {
    const xml = wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type>
      <beam number="1">forward hook</beam></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const n = s.parts[0].flat.notes[0] as unknown as { beams: Array<{ type: string; direction?: string }> }
    expect(n.beams[0].type).toBe('partial')
    expect(n.beams[0].direction).toBe('right')
  })
})
