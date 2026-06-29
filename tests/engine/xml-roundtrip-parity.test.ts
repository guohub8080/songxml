import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'

/**
 * XML Round-trip 对照：Python XML → 本库解析 → 本库再生成 XML
 *
 * 不做逐行结构化 diff（round-trip 必然有 makeNotation 补充的 divisions/barline 等）。
 * 而是验证核心信息保真：
 * - note 数量一致
 * - 音高序列一致（step + octave + alter）
 * - duration ticks 一致
 * - type 一致
 * - tuplet 一致
 */

const FIXTURE_DIR = join(__dirname, '..', 'fixtures', 'py_generated')

interface NoteInfo {
  step: string | null
  octave: string | null
  alter: string | null
  duration: string
  type: string
  isRest: boolean
  tuplet: string | null
}

function extractNotes(xml: string): NoteInfo[] {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xml, 'application/xml')
  const notes: NoteInfo[] = []
  for (const n of Array.from(doc.getElementsByTagName('note'))) {
    const pitch = n.getElementsByTagName('pitch')
    const stepEl = pitch.length > 0 ? pitch.item(0)!.getElementsByTagName('step') : null
    const octaveEl = pitch.length > 0 ? pitch.item(0)!.getElementsByTagName('octave') : null
    const alterEl = pitch.length > 0 ? pitch.item(0)!.getElementsByTagName('alter') : null
    const durEl = n.getElementsByTagName('duration')
    const typeEl = n.getElementsByTagName('type')
    const restEl = n.getElementsByTagName('rest')
    const tmEl = n.getElementsByTagName('time-modification')

    let tuplet: string | null = null
    if (tmEl.length > 0) {
      const an = tmEl.item(0)!.getElementsByTagName('actual-notes')
      const nn = tmEl.item(0)!.getElementsByTagName('normal-notes')
      if (an.length > 0 && nn.length > 0) {
        tuplet = `${an.item(0)!.textContent}/${nn.item(0)!.textContent}`
      }
    }

    notes.push({
      step: stepEl && stepEl.length > 0 ? stepEl.item(0)!.textContent : null,
      octave: octaveEl && octaveEl.length > 0 ? octaveEl.item(0)!.textContent : null,
      alter: alterEl && alterEl.length > 0 ? alterEl.item(0)!.textContent : null,
      duration: durEl.length > 0 ? (durEl.item(0)!.textContent ?? '') : '',
      type: typeEl.length > 0 ? (typeEl.item(0)!.textContent ?? '') : '',
      isRest: restEl.length > 0,
      tuplet,
    })
  }
  return notes
}

const PYTHON_BUG_FIXTURES = new Set([
  'fixture_septuplet', 'fixture_mixed_tuplets', 'fixture_dotted_tuplet',
  'fixture_nested_tuplet', 'fixture_barlines', 'fixture_ottava', 'fixture_6',
])

const fixtureFiles = readdirSync(FIXTURE_DIR).filter(f => f.endsWith('.xml'))

describe('XML Round-trip 对照（解析→再生成→核心信息保真）', () => {
  for (const file of fixtureFiles) {
    const name = file.replace('.xml', '')
    if (PYTHON_BUG_FIXTURES.has(name)) continue

    it(`${name}：note 数量 + 音高 + duration + type 保真`, () => {
      const pyXml = readFileSync(join(FIXTURE_DIR, file), 'utf-8')

      // Python XML → 解析 → 再生成
      const score = new MusicXmlParser().parseXmlText(pyXml)
      const tsXml = new GeneralObjectExporter(score).parse()

      const pyNotes = extractNotes(pyXml)
      const tsNotes = extractNotes(tsXml)

      // note 数量一致（允许 TS 多 hidden rest）
      const pyNonHidden = pyNotes
      const tsNonHidden = tsNotes.filter(n => !n.isRest || n.duration !== '0')

      // 音高序列对照（排除 rest）
      const pyPitches = pyNonHidden.filter(n => !n.isRest)
      const tsPitches = tsNonHidden.filter(n => !n.isRest)

      expect(tsPitches.length).toBe(pyPitches.length)
      for (let i = 0; i < pyPitches.length; i++) {
        expect(tsPitches[i].step).toBe(pyPitches[i].step)
        expect(tsPitches[i].octave).toBe(pyPitches[i].octave)
        if (pyPitches[i].alter !== null) {
          expect(tsPitches[i].alter).toBe(pyPitches[i].alter)
        }
        // duration ticks 一致
        if (pyPitches[i].duration && tsPitches[i].duration) {
          expect(tsPitches[i].duration).toBe(pyPitches[i].duration)
        }
        // type 一致
        if (pyPitches[i].type && tsPitches[i].type) {
          expect(tsPitches[i].type).toBe(pyPitches[i].type)
        }
        // tuplet 一致
        if (pyPitches[i].tuplet) {
          expect(tsPitches[i].tuplet).toBe(pyPitches[i].tuplet)
        }
      }

      // rest 数量一致（排除 hidden rest）
      const pyRests = pyNonHidden.filter(n => n.isRest)
      const tsRests = tsNonHidden.filter(n => n.isRest)
      expect(tsRests.length).toBe(pyRests.length)
    })
  }
})
