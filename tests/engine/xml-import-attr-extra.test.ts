import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'

/**
 * MusicXML 导入深度测试：staff-details / measure-style / ending overrideDisplay。
 *
 * 对照 xmlToM21.py:
 * - xmlToM21.py:6352 handleStaffDetails（staff-details 完整属性）
 * - xmlToM21.py:6464 handleMeasureStyle（measure-style multiple-rest）
 * - xmlToM21.py:5164-5212 xmlBarline ending（overrideDisplay/discontinue）
 */

const wrapWithAttrs = (attrsInner: string, inner: string) => `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions>${attrsInner}</attributes>
    ${inner}
  </measure></part>
</score-partwise>`

describe('MusicXML 导入：staff-details 完整属性', () => {
  it('staff-lines + staff-size + staff-type + print-object', () => {
    const xml = wrapWithAttrs(
      `<staff-details print-object="no" number="2"><staff-type>cue</staff-type><staff-lines>4</staff-lines><staff-size>21.2</staff-size></staff-details>`,
      `<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const stl = [...s.recurse()].find(e => e.classes.includes('StaffLayout')) as unknown as {
      staffLines: number; staffSize: number; number: number; hidden: boolean; staffType: string
    } | undefined
    expect(stl).toBeDefined()
    expect(stl!.staffLines).toBe(4)
    expect(stl!.staffSize).toBe(21.2)
    expect(stl!.number).toBe(2)
    expect(stl!.hidden).toBe(true)
    expect(stl!.staffType).toBe('cue')
  })

  it('print-object="yes" → hidden=false', () => {
    const xml = wrapWithAttrs(
      `<staff-details print-object="yes"><staff-lines>5</staff-lines></staff-details>`,
      `<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const stl = [...s.recurse()].find(e => e.classes.includes('StaffLayout')) as unknown as { hidden: boolean } | undefined
    expect(stl!.hidden).toBe(false)
  })

  it('无 staff-details 属性时不创建 StaffLayout', () => {
    const xml = wrapWithAttrs(``,
      `<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>`)
    const s = new MusicXmlParser().parseXmlText(xml)
    const stl = [...s.recurse()].find(e => e.classes.includes('StaffLayout'))
    expect(stl).toBeUndefined()
  })
})

describe('MusicXML 导入：measure-style multiple-rest', () => {
  it('<multiple-rest> 创建 fullMeasure Rest', () => {
    const xml = wrapWithAttrs(
      `<measure-style><multiple-rest>3</multiple-rest></measure-style>`,
      ``)
    const s = new MusicXmlParser().parseXmlText(xml)
    const rest = [...s.recurse()].find(e => e.classes.includes('Rest')) as unknown as { fullMeasure: string | boolean } | undefined
    expect(rest).toBeDefined()
    expect(rest!.fullMeasure).toBe('always')
  })

  it('use-symbols="yes" → useSymbols=true', () => {
    const xml = wrapWithAttrs(
      `<measure-style><multiple-rest use-symbols="yes">3</multiple-rest></measure-style>`,
      ``)
    const s = new MusicXmlParser().parseXmlText(xml)
    const rest = [...s.recurse()].find(e => e.classes.includes('Rest')) as unknown as { useSymbols: boolean } | undefined
    expect(rest).toBeDefined()
    expect(rest!.useSymbols).toBe(true)
  })
})

describe('MusicXML 导入：ending overrideDisplay', () => {
  it('ending 文本 "2." → overrideDisplay + number', () => {
    // ：Finale 常用 <ending number="1">2.</ending>
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1"><note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <barline location="right"><bar-style>light-heavy</bar-style><ending number="1" type="start">2.</ending></barline></measure>
    <measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <barline location="right"><bar-style>light-heavy</bar-style><ending number="1" type="stop"/></barline></measure>
  </part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const rb = [...s.recurse()].find(e => e.classes.includes('RepeatBracket')) as unknown as {
      number: number; overrideDisplay: string
    } | undefined
    expect(rb).toBeDefined()
    expect(rb!.number).toBe(2)  // 从 "2." 文本提取
    expect(rb!.overrideDisplay).toBe('2.')
  })

  it('ending number="1,2" → number=1', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1"><note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <barline location="right"><bar-style>light-heavy</bar-style><ending number="1,2" type="start">1, 2.</ending></barline></measure>
    <measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <barline location="right"><bar-style>light-heavy</bar-style><ending number="1,2" type="stop"/></barline></measure>
  </part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const rb = [...s.recurse()].find(e => e.classes.includes('RepeatBracket')) as unknown as { number: number } | undefined
    expect(rb).toBeDefined()
    expect(rb!.number).toBe(1)
  })

  it('ending type="discontinue" → completeStatus=true', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1"><note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <barline location="right"><bar-style>light-heavy</bar-style><ending number="1" type="start">1.</ending></barline></measure>
    <measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
      <barline location="right"><bar-style>light-heavy</bar-style><ending number="1" type="discontinue"/></barline></measure>
  </part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const rb = [...s.recurse()].find(e => e.classes.includes('RepeatBracket')) as unknown as { completeStatus: boolean } | undefined
    expect(rb).toBeDefined()
    expect(rb!.completeStatus).toBe(true)
  })
})
