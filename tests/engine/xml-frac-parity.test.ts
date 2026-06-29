import { describe, it, expect } from 'vitest'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'
import { Score, Part, Note, TrebleClef, TimeSignature } from '../../src/engine/index'
import { parseStringToXml } from './xml-frac-parity-helpers'

/**
 * 分数敏感场景的 XML 生成对照（Python 实测值）。
 *
 * 期望值来源：uv run python /tmp/py_ref.py（divisions=10080）
 *   三连音 8 分 dur=3360 (= 10080 × 1/3)
 *   五连音 16 分 dur=2016 (= 10080 × 1/5)
 *   附点四分 dur=15120 (= 10080 × 3/2)
 *   二分音符 dur=20160
 *
 * Note 构造用 duration 元组 [num, den] 触发 tuplet 自动推断。
 */

function buildScore(notes: Note[]): Score {
  const s = new Score()
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  for (const n of notes) p.append(n)
  s.append(p)
  return s
}

function getXml(s: Score): string {
  return new GeneralObjectExporter(s).parse()
}

describe('分数敏感 XML 对照 Python', () => {
  it('三连音 8 分：duration 精确（3360 = 10080/3）', () => {
    const s = buildScore([
      new Note('C4', { duration: [1, 3] }),
      new Note('D4', { duration: [1, 3] }),
      new Note('E4', { duration: [1, 3] }),
      new Note('F4', { duration: 1 }),
      new Note('G4', { duration: 1 }),
      new Note('A4', { duration: 1 }),
    ])
    const xml = getXml(s)
    const notes = parseStringToXml(xml)
    // 前三个三连音各 dur=3360
    expect(notes[0].step).toBe('C')
    expect(notes[0].duration).toBe('3360')
    expect(notes[0].tuplet).toBe('3/2')
    expect(notes[1].step).toBe('D')
    expect(notes[1].duration).toBe('3360')
    expect(notes[2].step).toBe('E')
    expect(notes[2].duration).toBe('3360')
  })

  it('五连音 16 分：duration 精确（2016 = 10080/5）', () => {
    const s = buildScore([
      new Note('C4', { duration: [1, 5] }),
      new Note('D4', { duration: [1, 5] }),
      new Note('E4', { duration: [1, 5] }),
      new Note('F4', { duration: [1, 5] }),
      new Note('G4', { duration: [1, 5] }),
    ])
    const xml = getXml(s)
    const notes = parseStringToXml(xml)
    expect(notes[0].step).toBe('C')
    expect(notes[0].duration).toBe('2016')
    expect(notes[0].tuplet).toBe('5/4')
    expect(notes.length).toBeGreaterThanOrEqual(5)
  })

  it('跨小节 tie：二分音符 dur=20160', () => {
    const s = buildScore([
      new Note('C4', { duration: 1 }),
      new Note('D4', { duration: 1 }),
      new Note('E4', { duration: 2 }),
    ])
    const xml = getXml(s)
    const notes = parseStringToXml(xml)
    const eNotes = notes.filter(n => n.step === 'E')
    expect(eNotes.length).toBeGreaterThanOrEqual(1)
    expect(eNotes[0].duration).toBe('20160')
  })

  it('附点四分 dur=15120（10080 × 3/2）', () => {
    const s = buildScore([
      new Note('C4', { duration: [3, 2] }),  // 附点四分 = 1.5
      new Note('D4', { duration: [3, 2] }),
      new Note('E4', { duration: 1 }),
    ])
    const xml = getXml(s)
    const notes = parseStringToXml(xml)
    expect(notes[0].step).toBe('C')
    expect(notes[0].duration).toBe('15120')
  })

  it('附点 + 三连音混合：精确', () => {
    const s = buildScore([
      new Note('C4', { duration: [3, 2] }),  // 附点四分 = 1.5
      new Note('D4', { duration: [1, 3] }),  // 三连音
      new Note('E4', { duration: [1, 3] }),
      new Note('F4', { duration: [1, 3] }),
    ])
    const xml = getXml(s)
    const notes = parseStringToXml(xml)
    expect(notes[0].step).toBe('C')
    expect(notes[0].duration).toBe('15120')
    expect(notes[1].step).toBe('D')
    expect(notes[1].duration).toBe('3360')
  })

  it('六个三连音跨小节：dur 全部精确 3360', () => {
    // 6 个三连音 = 2 拍，4/4 一小节装不下，应该分两个小节
    const s = buildScore([
      new Note('C4', { duration: [1, 3] }),
      new Note('D4', { duration: [1, 3] }),
      new Note('E4', { duration: [1, 3] }),
      new Note('F4', { duration: [1, 3] }),
      new Note('G4', { duration: [1, 3] }),
      new Note('A4', { duration: [1, 3] }),
      new Note('B4', { duration: [1, 3] }),
      new Note('C5', { duration: [1, 3] }),
      new Note('D5', { duration: [1, 3] }),
      new Note('E5', { duration: [1, 3] }),
      new Note('F5', { duration: [1, 3] }),
      new Note('G5', { duration: [1, 3] }),
    ])
    const xml = getXml(s)
    const notes = parseStringToXml(xml)
    // 所有音都应该是三连音 dur=3360
    const tripletNotes = notes.filter(n => n.tuplet === '3/2')
    expect(tripletNotes.length).toBe(12)
    for (const n of tripletNotes) {
      expect(n.duration).toBe('3360')
    }
  })
})

describe('三连音 + 普通四分混排（tuplet 分组 bug 修复验证）', () => {
  it('三连音 C 后跟普通四分 D：D 不被错误纳入 tuplet', () => {
    const s = buildScore([
      new Note('C4', { duration: [1, 3] }),  // 三连音 8 分
      new Note('D4', { duration: 1 }),        // 普通四分
      new Note('E4', { duration: 1 }),
      new Note('F4', { duration: 1 }),
    ])
    const xml = getXml(s)
    const notes = parseStringToXml(xml)
    // Python: C dur=3360 (tuplet), D dur=10080 (无 tuplet), E dur=10080, F dur=10080
    expect(notes[0].step).toBe('C')
    expect(notes[0].duration).toBe('3360')
    expect(notes[0].tuplet).toBe('3/2')
    // D 应是单个 dur=10080，无 tuplet，无 tie
    const dNotes = notes.filter(n => n.step === 'D')
    expect(dNotes.length).toBe(1)
    expect(dNotes[0].duration).toBe('10080')
    expect(dNotes[0].tuplet).toBe('')
    expect(dNotes[0].tie).toBeUndefined()
  })
})
