import { describe, it, expect } from 'vitest'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Staccato, Staccatissimo, Tenuto, Accent, StrongAccent, DetachedLegato } from '@engine/articulations/LengthDynamic'
import { UpBow, DownBow, Harmonic, OpenString, SnapPizzicato, Fingering, DoubleTongue, TripleTongue, Stopped } from '@engine/articulations/Technical'
import { Trill, Mordent, Turn, InvertedMordent, InvertedTurn, Shake } from '@engine/expressions/Ornaments'
import { Fermata } from '@engine/expressions/Expression'
import { Dynamic } from '@engine/dynamics/Dynamic'

/**
 * MusicXML 导入：ornaments/technical/articulations 完整 round-trip 测试。
 * 每个记号类型：导出 → 导入 → 验证类型保留。
 */

function roundTrip(n: Note): Note {
  const s = new Score()
  const p = new Part({ id: 'P1' })
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  p.append(n)
  s.append(p)
  const xml = s.toMusicXML()
  const s2 = new MusicXmlParser().parseXmlText(xml)
  return s2.parts[0].flat.notes[0]
}

describe('Articulations round-trip（完整覆盖）', () => {
  const cases: Array<[string, new () => unknown]> = [
    ['Staccato', Staccato],
    ['Staccatissimo', Staccatissimo],
    ['Tenuto', Tenuto],
    ['Accent', Accent],
    ['StrongAccent', StrongAccent],
    ['DetachedLegato', DetachedLegato],
  ]
  for (const [name, Klass] of cases) {
    it(`${name} round-trip`, () => {
      const n = new Note('C4', { duration: 1 })
      n.articulations.push(new Klass() as never)
      const result = roundTrip(n)
      expect(result.articulations.some(a => a.constructor.name === name || a.classes.includes(name))).toBe(true)
    })
  }
})

describe('Technical round-trip（完整覆盖）', () => {
  const cases: Array<[string, new () => unknown]> = [
    ['UpBow', UpBow],
    ['DownBow', DownBow],
    ['Harmonic', Harmonic],
    ['OpenString', OpenString],
    ['SnapPizzicato', SnapPizzicato],
    ['Fingering', Fingering],
    ['DoubleTongue', DoubleTongue],
    ['TripleTongue', TripleTongue],
    ['Stopped', Stopped],
  ]
  for (const [name, Klass] of cases) {
    it(`${name} round-trip`, () => {
      const n = new Note('C4', { duration: 1 })
      n.articulations.push(new Klass() as never)
      const result = roundTrip(n)
      expect(result.articulations.some(a => a.constructor.name === name || a.classes.includes(name))).toBe(true)
    })
  }
})

describe('Ornaments round-trip（完整覆盖）', () => {
  const cases: Array<[string, new () => unknown]> = [
    ['Trill', Trill],
    ['Mordent', Mordent],
    ['Turn', Turn],
    ['InvertedMordent', InvertedMordent],
    ['InvertedTurn', InvertedTurn],
    ['Shake', Shake],
  ]
  for (const [name, Klass] of cases) {
    it(`${name} round-trip`, () => {
      const n = new Note('C4', { duration: 1 })
      n.expressions.push(new Klass() as never)
      const result = roundTrip(n)
      expect(result.expressions.some(e => e.constructor.name === name || e.classes.includes(name))).toBe(true)
    })
  }
})

describe('Expressions round-trip', () => {
  it('Fermata round-trip', () => {
    const n = new Note('C4', { duration: 1 })
    n.expressions.push(new Fermata())
    const result = roundTrip(n)
    expect(result.expressions.some(e => e.classes.includes('Fermata'))).toBe(true)
  })
})

describe('Dynamic direction round-trip', () => {
  for (const dyn of ['pp', 'p', 'mp', 'mf', 'f', 'ff', 'sfz']) {
    it(`Dynamic ${dyn} round-trip`, () => {
      const s = new Score()
      const p = new Part({ id: 'P1' })
      p.append(new TimeSignature({ beats: 4, beatType: 4 }))
      p.insert(0, new Dynamic(dyn) as never)
      p.append(new Note('C4', { duration: 1 }))
      s.append(p)
      const s2 = new MusicXmlParser().parseXmlText(s.toMusicXML())
      const dyns = s2.parts[0].flat.getElementsByClass('Dynamic' as never)
      expect(dyns.length).toBeGreaterThanOrEqual(1)
      expect((dyns[0] as unknown as { value: string }).value).toBe(dyn)
    })
  }
})

describe('MusicXML 导入：backup/forward offset', () => {
  it('forward 推进 offset', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>10080</divisions></attributes>
      <forward><duration>10080</duration></forward>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`
    const s = new MusicXmlParser().parseXmlText(xml)
    const notes = s.parts[0].flat.notes
    expect(notes.length).toBe(1)
    expect(notes[0].offset).toBe(1) // offset by 1 quarter from forward
  })
})
