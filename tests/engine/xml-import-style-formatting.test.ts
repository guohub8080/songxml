import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'

/**
 * MusicXML 导入样式解析测试： xmlToM21.py 的
 * setTextFormatting / setPrintStyleAlign / setLineStyle / setPlacement。
 */

const wrap = (inner: string) => `<?xml version="1.0"?><score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1">
    <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
    ${inner}
  </measure></part></score-partwise>`

describe('setTextFormatting / xmlToTextExpression（对照 xmlToM21.py:336/5673）', () => {
  it('<words> 完整 font/position/color/justify/enclosure 解析', () => {
    const xml = wrap(`<direction><direction-type><words default-y="17" font-family="Courier,monospaced" font-style="italic" font-size="24" font-weight="bold" relative-x="-6" color="#FF0000" justify="center" valign="top" enclosure="rectangle">a tempo</words></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const te = (s.parts[0].flat as any).getElementsByClass('TextExpression')[0]
    const st = te.style
    expect(te.content).toBe('a tempo')
    expect(st.relativeX).toBe(-6)
    expect(st.absoluteY).toBe(17)
    expect(st.fontFamily).toEqual(['Courier', 'monospaced'])
    expect(st.fontStyle).toBe('italic')
    expect(st.fontSize).toBe(24)
    expect(st.fontWeight).toBe('bold')
    expect(st.color).toBe('#FF0000')
    expect(st.justify).toBe('center')
    expect(st.alignVertical).toBe('top')
    expect(st.enclosure).toBe('rectangle')
  })

  it('text-decoration/rotation/letter-spacing/line-height/lang/text-direction', () => {
    const xml = wrap(`<direction><direction-type><words text-decoration="underline" text-rotation="45" letter-spacing="2" line-height="1.5" lang="it" text-direction="ltr">cresc.</words></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const te = (s.parts[0].flat as any).getElementsByClass('TextExpression')[0]
    const st = te.style
    expect(st.textDecoration).toBe('underline')
    expect(st.textRotation).toBe(45)
    expect(st.letterSpacing).toBe(2)
    expect(st.lineHeight).toBe(1.5)
    expect(st.language).toBe('it')
    expect(st.textDirection).toBe('ltr')
  })

  it('<rehearsal> 用 setTextFormatting', () => {
    const xml = wrap(`<direction><direction-type><rehearsal default-x="10" font-weight="bold" color="#00FF00">A</rehearsal></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const rm = (s.parts[0].flat as any).getElementsByClass('RehearsalMark')[0]
    expect(rm.content).toBe('A')
    expect(rm.style.absoluteX).toBe(10)
    expect(rm.style.fontWeight).toBe('bold')
    expect(rm.style.color).toBe('#00FF00')
  })
})

describe('setLineStyle / setPlacement（对照 xmlToM21.py:355/457）', () => {
  it('slur line-type=dashed + dash-length + placement', () => {
    const xml = wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><notations><slur type="start" number="1" line-type="dashed" dash-length="3" space-length="2" placement="above"/></notations></note>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><notations><slur type="stop" number="1"/></notations></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const sb = (s as any).spannerBundle
    const sl = sb.getByClass('Slur')[0]
    expect(sl).toBeTruthy()
    expect(sl.lineType).toBe('dashed')
    expect(sl.placement).toBe('above')
    expect(sl.style.dashLength).toBe(3)
    expect(sl.style.spaceLength).toBe(2)
  })

  it('glissando line-type + printStyle', () => {
    const xml = wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><notations><glissando type="start" number="1" line-type="wavy" default-x="5" color="#0000FF"/></notations></note>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><notations><glissando type="stop" number="1"/></notations></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const sb = (s as any).spannerBundle
    const gl = sb.getByClass('Glissando')[0]
    expect(gl).toBeTruthy()
    expect(gl.lineType).toBe('wavy')
    expect(gl.style.absoluteX).toBe(5)
    expect(gl.style.color).toBe('#0000FF')
  })

  it('slide 无 line-type → 默认 solid', () => {
    const xml = wrap(`<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><notations><slide type="start" number="1"/></notations></note>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><notations><slide type="stop" number="1"/></notations></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const sb = (s as any).spannerBundle
    const gl = sb.getByClass('Glissando')[0]
    expect(gl).toBeTruthy()
    expect(gl.lineType).toBe('solid')
    expect(gl.slideType).toBe('continuous')
  })
})

describe('setDynamicsDirection 多力度 per direction（对照 xmlToM21.py:5649）', () => {
  it('一个 <dynamics> 含多个力度标记（<pp/><subito/>）', () => {
    const xml = wrap(`<direction placement="above"><direction-type><dynamics default-x="10"><pp/><subito/></dynamics></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const dyns = (s.parts[0].flat as any).getElementsByClass('Dynamic')
    expect(dyns.length).toBe(2)
    expect(dyns[0].value).toBe('pp')
    expect(dyns[0].offset).toBe(0)
    expect(dyns[0].style.absoluteX).toBe(10)
    expect(dyns[0].placement).toBe('above')
    expect(dyns[1].value).toBe('subito')
    expect(dyns[1].offset).toBe(0)
    expect(dyns[1].placement).toBe('above')
  })

  it('other-dynamic 自定义力度文本 + placement 继承', () => {
    const xml = wrap(`<direction placement="below"><direction-type><dynamics><other-dynamic>mp-ish</other-dynamic></dynamics></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const dyns = (s.parts[0].flat as any).getElementsByClass('Dynamic')
    expect(dyns.length).toBe(1)
    expect(dyns[0].value).toBe('mp-ish')
    expect(dyns[0].placement).toBe('below')
  })

  it('单一力度 <f/> 仍正确（回归）', () => {
    const xml = wrap(`<direction placement="above"><direction-type><dynamics><f/></dynamics></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const dyns = (s.parts[0].flat as any).getElementsByClass('Dynamic')
    expect(dyns.length).toBe(1)
    expect(dyns[0].value).toBe('f')
    expect(dyns[0].placement).toBe('above')
  })
})

describe('parseXmlScorePart part-name/abbreviation（对照 xmlToM21.py:1605）', () => {
  it('part-name 含换行 → clean（strip + \\n→空格）', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>Grand\nPiano</part-name></score-part></part-list>
      <part id="P1"><measure number="1"><attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    expect(s.parts[0].name).toBe('Grand Piano')
  })

  it('part-name print-object="no" → style.printPartName=false', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name print-object="no">Piano</part-name><part-abbreviation print-object="no">Pno.</part-abbreviation></score-part></part-list>
      <part id="P1"><measure number="1"><attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const part = s.parts[0]
    expect((part.style as any).printPartName).toBe(false)
    expect((part.style as any).printPartAbbreviation).toBe(false)
  })

  it('默认 print-object → printPartName=true', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
      <part id="P1"><measure number="1"><attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    expect((s.parts[0].style as any).printPartName).toBe(true)
  })
})

describe('styleFromXmlDefaults / xmlAppearanceToStyle（对照 xmlToM21.py:1021/1099）', () => {
  const xml = `<?xml version="1.0"?><score-partwise version="4.0">
<defaults>
<appearance>
<line-width type="beam">5</line-width>
<line-width type="ledger">1.5625</line-width>
<note-size type="grace">60</note-size>
<distance type="hyphen">0.5</distance>
<other-appearance type="sharps">dotted</other-appearance>
</appearance>
<music-font font-family="Maestro, Opus" font-weight="bold" />
<word-font font-family="Garamond" font-style="italic" />
<lyric-font name="verse" font-size="12" />
<lyric-font name="chorus" font-size="14" />
<lyric-language name="verse" xml:lang="fr" />
<lyric-language name="chorus" xml:lang="en" />
</defaults>
<part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>`

  it('appearance: line-width/note-size/distance/other-appearance', () => {
    const st = new MusicXmlParser().parseXmlText(xml).style as any
    expect(st.lineWidths).toEqual([['beam', 5], ['ledger', 1.5625]])
    expect(st.noteSizes).toEqual([['grace', 60]])
    expect(st.distances).toEqual([['hyphen', 0.5]])
    expect(st.otherAppearances).toEqual([['sharps', 'dotted']])
  })

  it('music-font / word-font → TextStyle', () => {
    const st = new MusicXmlParser().parseXmlText(xml).style as any
    expect(st.musicFont.fontFamily).toEqual(['Maestro', 'Opus'])
    expect(st.musicFont.fontWeight).toBe('bold')
    expect(st.wordFont.fontFamily).toEqual(['Garamond'])
    expect(st.wordFont.fontStyle).toBe('italic')
  })

  it('lyric-font (多个) / lyric-language (多个)', () => {
    const st = new MusicXmlParser().parseXmlText(xml).style as any
    expect(st.lyricFonts.map((x: any) => [x[0], x[1].fontSize])).toEqual([['verse', 12], ['chorus', 14]])
    expect(st.lyricLanguages).toEqual([['verse', 'fr'], ['chorus', 'en']])
  })
})

describe('separateOutPartStaves 多 staff 分离（对照 xmlToM21.py:1841）', () => {
  it('2-staff Part → 2 PartStaff（按 staff 分配 note/clef）', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
<part id="P1">
<measure number="1">
<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>
<staves>2</staves>
<clef number="1"><sign>G</sign><line>2</line></clef>
<clef number="2"><sign>F</sign><line>4</line></clef>
</attributes>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><staff>1</staff></note>
<note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><staff>1</staff></note>
<note><pitch><step>G</step><octave>3</octave></pitch><duration>1</duration><type>quarter</type><staff>2</staff></note>
<note><pitch><step>C</step><octave>3</octave></pitch><duration>1</duration><type>quarter</type><staff>2</staff></note>
</measure>
</part></score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    expect(s.parts.length).toBe(2)
    const s1 = s.parts[0] as any
    const s2 = s.parts[1] as any
    expect(s1.id).toBe('P1-Staff1')
    expect(s1.flat.notes.map((n: any) => n.pitch.nameWithOctave)).toEqual(['C4', 'E4'])
    expect(s2.id).toBe('P1-Staff2')
    expect(s2.flat.notes.map((n: any) => n.pitch.nameWithOctave)).toEqual(['G3', 'C3'])
  })

  it('单 staff Part 不分离（maxStaves=1）', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0">
<part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
<part id="P1">
<measure number="1"><attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>
</measure></part></score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    expect(s.parts.length).toBe(1)
    expect(s.parts[0].id).toBe('P1')
  })
})
