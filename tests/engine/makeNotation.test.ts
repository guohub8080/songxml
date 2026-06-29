import { describe, it, expect } from 'vitest'
import {
  Score, Part, Note, Rest, Chord,
  TrebleClef, KeySignature, Key, TimeSignature, MetronomeMark,
} from '../../src/engine/index'

/** 构造一个测试用 Score（内联，不依赖 playground presets）。 */
function buildScore(build: (p: Part) => void): string {
  const s = new Score()
  const p = new Part({ id: 'P1' })
  build(p)
  s.append(p)
  return s.toMusicXML()
}

describe('makeNotation 多小节场景', () => {
  it('三连音：产出 time-modification', () => {
    const xml = buildScore(p => {
      p.append(new TrebleClef())
      p.append(new TimeSignature({ beats: 4, beatType: 4 }))
      // 3 个三连八分 (ql=1/3 each) + 3 个四分 = 4/4 一小节
      p.append(new Note('C4', { duration: [1, 3] }))
      p.append(new Note('D4', { duration: [1, 3] }))
      p.append(new Note('E4', { duration: [1, 3] }))
      p.append(new Note('F4', { duration: 1 }))
      p.append(new Note('G4', { duration: 1 }))
      p.append(new Note('A4', { duration: 1 }))
    })
    // 3 个三连音 → 3 个 time-modification
    expect((xml.match(/<time-modification>/g) || []).length).toBe(3)
    expect(xml).toContain('<actual-notes>3</actual-notes><normal-notes>2</normal-notes>')
  })

  it('卡农进行：和弦多小节', () => {
    const xml = buildScore(p => {
      p.append(new TrebleClef())
      p.append(new TimeSignature({ beats: 4, beatType: 4 }))
      for (let i = 0; i < 8; i++) {
        p.append(new Chord(['C4', 'E4', 'G4', 'C5'], { duration: 1 }))
      }
    })
    expect((xml.match(/<chord \/>/g) || []).length).toBe(24)
  })

  it('跨小节连音线：跨界切分 + tie', () => {
    const xml = buildScore(p => {
      p.append(new TrebleClef())
      p.append(new TimeSignature({ beats: 4, beatType: 4 }))
      p.append(new Note('C4', { duration: 1 }))
      p.append(new Note('E4', { duration: 1 }))
      p.append(new Note('G4', { duration: 3 })) // 附点二分跨界
    })
    expect(xml).toContain('<tie type="start" />')
    expect(xml).toContain('<tie type="stop" />')
    expect((xml.match(/<measure implicit="no" number=/g) || []).length).toBeGreaterThanOrEqual(2)
  })

  it('A小调：Key fifths + 多小节', () => {
    const xml = buildScore(p => {
      p.append(new TrebleClef())
      p.append(new Key({ tonic: 'A', mode: 'minor' }))
      p.append(new TimeSignature({ beats: 3, beatType: 4 }))
      // 6 个四分 = 2 小节 (3/4)
      for (const n of ['A4', 'C5', 'E5', 'G4', 'F4', 'E4']) {
        p.append(new Note(n, { duration: 1 }))
      }
    })
    expect(xml).toContain('<fifths>0</fifths><mode>minor</mode>')
    expect((xml.match(/<measure implicit="no" number=/g) || []).length).toBe(2)
  })
})
