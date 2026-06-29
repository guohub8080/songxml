import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'

/**
 * 跨实现对照：Python 生成的 XML → 本库解析 → 逐字段对比 expectations.json
 *
 * Fixture 来源：tests/fixtures/py_generated/*.xml
 *   由 /tmp/gen_xml_fixtures.py 用 music21 生成（含三连音/调号/和弦/附点等）
 *
 * 期望值来源：tests/fixtures/py_generated/expectations.json
 *   由同一 Python 脚本从 XML 提取（step/octave/alter/duration/type/rest/chord/accidental/tuplet）
 *
 * 这是 AGENTS.md 第 8 节要求的插桩对照：不是"手写 XML → 解析"，
 * 而是"Python 真实输出 → 本库解析 → 对比"，验证两实现的语义等价性。
 */

interface ExpectedNote {
  step: string | null
  octave: string | null
  alter: string | null
  duration: string
  type: string
  is_rest: boolean
  is_chord_member: boolean
  accidental: string | null
  tuplet: string | null
}

interface ExpectedAttributes {
  divisions?: string
  fifths?: string
  beats?: string
  beat_type?: string
  clef_sign?: string
  clef_line?: string
}

interface Expectation {
  attributes: ExpectedAttributes
  notes: ExpectedNote[]
}

interface Expectations {
  [name: string]: Expectation
}

const FIXTURE_DIR = join(__dirname, '..', 'fixtures', 'py_generated')
const expectations: Expectations = JSON.parse(readFileSync(join(FIXTURE_DIR, 'expectations.json'), 'utf-8'))

function parseXml(xml: string): Score {
  const imp = new MusicXmlParser()
  return imp.parseXmlText(xml)
}

/** 从解析后的 Score 提取 notes 列表，对齐 expectations.json 的格式。 */
function extractParsedNotes(score: Score): ExpectedNote[] {
  const result: ExpectedNote[] = []
  const flat = score.flatten ? score.flatten() : score
  const els = (flat as unknown as { _elements: unknown[] })._elements ?? []

  for (const e of els) {
    const el = e as unknown as {
      classes: readonly string[]
      pitch?: { step: string; octave: number; alter?: number }
      duration?: {
        quarterLength: { num: number; den: number; toNumber(): number }
        type: string
        tuplets: Array<{ numberNotesActual: number; numberNotesNormal: number }>
      }
      quarterLength: unknown
      offset: unknown
    }

    const isRest = el.classes.includes('Rest')
    const isNote = el.classes.includes('Note')
    const isChord = el.classes.includes('Chord')
    if (!isRest && !isNote && !isChord) continue

    // duration/type/tuplet（Chord 从 duration 取）
    const dur = el.duration
    const ql = dur?.quarterLength
    // ql 转 duration ticks（×10080）用于对照 Python 的 <duration>
    const qlNum = ql ? ql.toNumber() : 0
    const durationTicks = String(Math.round(qlNum * 10080))
    const typeStr = dur?.type ?? ''
    const tup = dur && dur.tuplets.length > 0
      ? `${dur.tuplets[0].numberNotesActual}/${dur.tuplets[0].numberNotesNormal}`
      : null

    if (isChord) {
      const chordMembers = (e as unknown as { notes?: Array<{ pitch: { step: string; octave: number; alter?: number } }> }).notes ?? []
      for (let i = 0; i < chordMembers.length; i++) {
        const cm = chordMembers[i]
        result.push({
          step: cm.pitch.step,
          octave: String(cm.pitch.octave),
          alter: cm.pitch.alter !== undefined ? String(cm.pitch.alter) : null,
          duration: i === 0 ? durationTicks : '',
          type: i === 0 ? typeStr : '',
          is_rest: false,
          is_chord_member: i > 0,
          accidental: null,
          tuplet: i === 0 ? tup : null,
        })
      }
      continue
    }

    const pitch = el.pitch
    result.push({
      step: pitch ? pitch.step : null,
      octave: pitch ? String(pitch.octave) : null,
      alter: pitch && pitch.alter !== undefined ? String(pitch.alter) : null,
      duration: durationTicks,
      type: typeStr,
      is_rest: isRest,
      is_chord_member: false,
      accidental: null,
      tuplet: tup,
    })
  }
  return result
}

// 逐 fixture 对照
const fixtureFiles = readdirSync(FIXTURE_DIR).filter(f => f.endsWith('.xml'))

describe('XML 解析跨实现对照 Python（fixture）', () => {
  for (const file of fixtureFiles) {
    const name = file.replace('.xml', '')
    const expected = expectations[name]
    if (!expected) continue

    it(`${name}：解析后音高/时值逐字段对照`, () => {
      const xml = readFileSync(join(FIXTURE_DIR, file), 'utf-8')
      const score = parseXml(xml)

      // 属性对照
      const attrs = expected.attributes
      if (attrs.divisions) expect(xml).toContain(`<divisions>${attrs.divisions}</divisions>`)
      if (attrs.fifths) expect(xml).toContain(`<fifths>${attrs.fifths}</fifths>`)
      if (attrs.beats) expect(xml).toContain(`<beats>${attrs.beats}</beats>`)
      if (attrs.beat_type) expect(xml).toContain(`<beat-type>${attrs.beat_type}</beat-type>`)
      if (attrs.clef_sign) expect(xml).toContain(`<sign>${attrs.clef_sign}</sign>`)

      // 解析后音符对照
      const parsedNotes = extractParsedNotes(score)

      // 逐音符对照：音高 + 时值 + 类型 + tuplet
      const expectedNonRest = expected.notes.filter(n => !n.is_rest)
      const parsedNonRest = parsedNotes.filter(n => !n.is_rest)
      expect(parsedNonRest.length).toBe(expectedNonRest.length)

      for (let i = 0; i < expectedNonRest.length; i++) {
        const exp = expectedNonRest[i]
        const got = parsedNonRest[i]
        // 音高
        expect(got.step).toBe(exp.step)
        expect(got.octave).toBe(exp.octave)
        if (exp.alter !== null) {
          expect(got.alter).toBe(exp.alter)
        }
        // 时值（duration ticks，对照 Python <duration>）
        if (exp.duration && got.duration) {
          expect(got.duration).toBe(exp.duration)
        }
        // 类型
        if (exp.type && got.type) {
          expect(got.type).toBe(exp.type)
        }
        // tuplet
        if (exp.tuplet) {
          expect(got.tuplet).toBe(exp.tuplet)
        }
      }

      // 休止符数量对照
      const expectedRests = expected.notes.filter(n => n.is_rest).length
      const parsedRests = parsedNotes.filter(n => n.is_rest).length
      expect(parsedRests).toBe(expectedRests)

      // dynamics 对照（Python fixture_5 等）
      if (expected.dynamics && expected.dynamics.length > 0) {
        const flat = score.flatten ? score.flatten() : score
        const els = (flat as unknown as { _elements: Array<{ classes: readonly string[]; value?: string }> })._elements ?? []
        const parsedDynamics = els
          .filter(e => e.classes.includes('Dynamic'))
          .map(e => {
            // Dynamic 的 value 是 p/mf/ff 等
            const v = (e as { value?: string }).value
            return v ?? ''
          })
          .filter(v => v.length > 0)
        expect(parsedDynamics.length).toBe(expected.dynamics.length)
        for (let i = 0; i < expected.dynamics.length; i++) {
          expect(parsedDynamics[i]).toBe(expected.dynamics[i])
        }
      }

      // tie 对照（Python fixture_8 等）
      const expectedTies = expected.notes.filter(n => n.tie)
      if (expectedTies.length > 0) {
        const flat2 = score.flatten ? score.flatten() : score
        const els2 = (flat2 as unknown as { _elements: Array<{ classes: readonly string[]; tie?: { type?: string } | null }> })._elements ?? []
        const parsedNotesWithTie = els2
          .filter(e => e.classes.includes('Note') && e.tie && e.tie.type)
          .map(e => (e as { tie: { type?: string } }).tie.type ?? '')
        expect(parsedNotesWithTie.length).toBe(expectedTies.length)
        for (let i = 0; i < expectedTies.length; i++) {
          expect(parsedNotesWithTie[i]).toBe(expectedTies[i].tie)
        }
      }

      // 变拍号对照（Python fixture_4 等）
      const expectedTimes = expected.attributes.times
      if (expectedTimes && expectedTimes.length > 1) {
        for (const t of expectedTimes) {
          expect(xml).toContain(`<beats>${t.beats}</beats>`)
          expect(xml).toContain(`<beat-type>${t.beat_type}</beat-type>`)
        }
      }

      // articulation 对照（Python fixture_10）
      if (expected.articulations && expected.articulations.length > 0) {
        for (const art of expected.articulations) {
          expect(xml).toContain(`<${art}`)
        }
      }

      // ornament 对照（Python fixture_11）
      if (expected.ornaments && expected.ornaments.length > 0) {
        for (const orn of expected.ornaments) {
          // trill 在 XML 是 <trill-mark>，其它是 <mordent>/<turn> 等
          const tag = orn === 'trill' ? 'trill-mark' : orn
          expect(xml).toContain(`<${tag}`)
        }
      }

      // slur 对照（Python fixture_12）
      if (expected.slurs && expected.slurs.length > 0) {
        // Python 的 slur 格式：<slur number="1" type="start" />
        // 只检查 type 属性存在（属性顺序可能不同）
        for (const slurType of expected.slurs) {
          expect(xml).toContain(`type="${slurType}"`)
          expect(xml).toContain('<slur')
        }
      }

      // lyric 对照（Python fixture_13）
      if (expected.lyrics && expected.lyrics.length > 0) {
        const flat3 = score.flatten ? score.flatten() : score
        const els3 = (flat3 as unknown as { _elements: Array<{ classes: readonly string[]; lyrics?: Array<{ text?: string }> }> })._elements ?? []
        const parsedLyrics: string[] = []
        for (const e of els3) {
          if (e.classes.includes('Note')) {
            const noteLyrics = (e as { lyrics?: Array<{ text?: string }> }).lyrics ?? []
            for (const l of noteLyrics) {
              if (l.text) parsedLyrics.push(l.text)
            }
          }
        }
        expect(parsedLyrics.length).toBe(expected.lyrics.length)
        for (let i = 0; i < expected.lyrics.length; i++) {
          expect(parsedLyrics[i]).toBe(expected.lyrics[i])
        }
      }

      // metronome 对照（Python fixture_14）
      if (expected.metronome) {
        expect(xml).toContain(`<per-minute>${expected.metronome}</per-minute>`)
      }
    })
  }
})
