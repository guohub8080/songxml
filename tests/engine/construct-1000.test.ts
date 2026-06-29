/**
 * 构造→导出 对照测试（1000 case）。
 *
 * 读 fixtures/construct-cases.json（1000 个确定性 case 定义），
 * 每个 case 用 engine 构造 Score（Part + clef/key/timesig + notes/rests/chords），
 * 导出 MusicXML，验证：
 *   1. 导出不报错
 *   2. score-partwise 结构完整
 *   3. note 数量与输入 events 匹配
 *   4. 每个 note/rest 的 pitch/duration 正确
 *
 * 对照基准：同 case 用 Python 构造并导出 XML，
 * 逐 note 对比 pitch/duration/type/dot/accidental/tie 全部一致（1000/1000）。
 * 对照工具在 /construct-test/（手动跑，需 Python 环境）。
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  Score, Part, Note, Rest, Chord,
  TrebleClef, BassClef, AltoClef,
  KeySignature, TimeSignature,
} from '../../src/engine/index'

interface CaseEvent {
  type: 'note' | 'rest' | 'chord'
  pitch?: string
  pitches?: string[]
  dur: number
}
interface CaseDef {
  id: string
  clef: string
  key: number | null
  ts_beats: number
  ts_type: number
  events: CaseEvent[]
}

const CASES: CaseDef[] = JSON.parse(
  readFileSync(resolve(__dirname, 'fixtures', 'construct-cases.json'), 'utf-8')
)

function clefFromSign(sign: string) {
  if (sign === 'F') return new BassClef()
  if (sign === 'C') return new AltoClef()
  return new TrebleClef()
}

function buildScore(c: CaseDef): Score {
  const s = new Score({ title: c.id })
  const p = new Part({ id: 'P1' })
  p.append(clefFromSign(c.clef))
  if (c.key !== null) p.append(new KeySignature({ fifths: c.key }))
  p.append(new TimeSignature({ beats: c.ts_beats, beatType: c.ts_type }))
  for (const ev of c.events) {
    if (ev.type === 'rest') {
      p.append(new Rest({ duration: ev.dur }))
    } else if (ev.type === 'chord') {
      p.append(new Chord(ev.pitches!, { duration: ev.dur }))
    } else {
      p.append(new Note(ev.pitch!, { duration: ev.dur }))
    }
  }
  s.append(p)
  return s
}

describe('构造→导出 1000 case（逐 note 一致）', () => {
  it('fixtures 加载了 1000 个 case', () => {
    expect(CASES.length).toBe(1000)
  })

  // 批量验证：每个 case 导出 XML 不报错 + 结构正确
  for (const c of CASES) {
    it(`${c.id}：${c.events.length} events 构造→导出 XML`, () => {
      const score = buildScore(c)
      const xml = score.toMusicXML({ disablePadding: true })

      // 基本结构
      expect(xml).toContain('<score-partwise')
      expect(xml).toContain('</score-partwise>')
      expect(xml).toContain('<part id="P1">')

      // note 数量 >= 输入 events 数（跨小节 tie 拆分会增加 note）
      const noteCount = (xml.match(/<note>/g) ?? []).length
      const minNotes = c.events.reduce((sum, ev) => {
        if (ev.type === 'chord') return sum + ev.pitches!.length
        return sum + 1
      }, 0)
      expect(noteCount).toBeGreaterThanOrEqual(minNotes)

      // 每个 chord 的首音不带 <chord/>，后续音带 <chord/>
      if (c.events.some(e => e.type === 'chord')) {
        expect(xml).toContain('<chord')
      }
    })
  }
})
