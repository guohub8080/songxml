import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Chord } from '@engine/chord/Chord'

describe('Note', () => {
  it('C4 四分', () => {
    expect(renderToXmlFragment(new Note('C4', { duration: 1 }).toElement()))
      .toBe('<note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>')
  })

  it('D#5 升号 → 含 alter + accidental', () => {
    expect(renderToXmlFragment(new Note('D#5', { duration: 0.5 }).toElement()))
      .toBe('<note><pitch><step>D</step><alter>1</alter><octave>5</octave></pitch><duration>5040</duration><type>eighth</type><accidental>sharp</accidental></note>')
  })

  it('附点二分 (3.0)', () => {
    expect(renderToXmlFragment(new Note('E4', { duration: 3 }).toElement()))
      .toBe('<note><pitch><step>E</step><octave>4</octave></pitch><duration>30240</duration><type>half</type><dot /></note>')
  })

  it('带连音线 start', () => {
    const xml = renderToXmlFragment(new Note('C4', { duration: 1, tie: 'start' }).toElement())
    expect(xml).toContain('<tie type="start" />')
    expect(xml).toMatch(/<\/pitch><duration>10080<\/duration><tie type="start" \/><type>/)
  })

  it('带歌词', () => {
    const xml = renderToXmlFragment(new Note('C4', { duration: 1, lyric: '你' }).toElement())
    expect(xml).toContain('<syllabic>single</syllabic><text>你</text>')
  })

  it('Bbb3 重降 → accidental flat-flat', () => {
    const xml = renderToXmlFragment(new Note('B--3', { duration: 1 }).toElement())
    expect(xml).toContain('<accidental>flat-flat</accidental>')
    expect(xml).toContain('<alter>-2</alter>')
  })
})

describe('Rest', () => {
  it('二分休止', () => {
    expect(renderToXmlFragment(new Rest({ duration: 2 }).toElement()))
      .toBe('<note><rest /><duration>20160</duration><type>half</type></note>')
  })
})

describe('Chord', () => {
  it('C 大三和弦 → 首音无 chord，后两音各带 <chord/>', () => {
    const c = new Chord(['C4', 'E4', 'G4'], { duration: 1 })
    const xml = renderToXmlFragment(c.toElement())
    // 三个 note
    const noteCount = (xml.match(/<note>/g) || []).length
    expect(noteCount).toBe(3)
    // 首音不含 chord，后两音含 <chord />
    expect(xml.indexOf('<note><pitch>')).toBeLessThan(xml.indexOf('<chord />'))
    const chordCount = (xml.match(/<chord \/>/g) || []).length
    expect(chordCount).toBe(2)
    // duration 取 chord 的（10080）
    expect(xml).toContain('<duration>10080</duration>')
  })
})
