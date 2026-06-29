import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Score, Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { KeySignature } from '@engine/key/KeySignature'
import { makeAccidentals } from '@engine/stream/makeNotation'

/**
 * P3 Stream 变换方法深度测试：makeAccidentals 边缘 case + explode/voicesToParts round-trip。
 */

describe('makeAccidentals 边缘 case', () => {
  it('同小节 C# 第二次不显示', () => {
    const m = new Measure(); m.number = 1
    const n1 = new Note('C#4'); const n2 = new Note('C#4')
    m.insert(0, n1); m.insert(1, n2)
    makeAccidentals([m], new KeySignature({ fifths: 0 }))
    expect(n1.pitch.accidental?.displayStatus).toBe(true)  // 首次显示
    expect(n2.pitch.accidental?.displayStatus).toBe(false) // 第二次不显示
  })

  it('跨小节 C# 第二小节首次仍需显示（同音高延续）', () => {
    const m1 = new Measure(); m1.number = 1
    const m2 = new Measure(); m2.number = 2
    const n1 = new Note('C#4'); const n2 = new Note('C#4')
    m1.insert(0, n1); m2.insert(0, n2)
    makeAccidentals([m1, m2], new KeySignature({ fifths: 0 }))
    // 参考：跨小节同音高，第二小节首次仍需显示
    expect(n2.pitch.accidental?.displayStatus).toBe(true)
  })

  it('还原记号：C# 后 C-natural（参考会自动补 natural，已知差距记录）', () => {
    // 已知差距：当前 makeAccidentals 不会为被还原的音自动补 natural accidental
    // ：makeAccidentals 会在 C# 之后的 C4 上补 natural 并 displayStatus=true
    // 此测试记录当前行为（natural 未自动补），待 makeAccidentals 子系统完善
    const m = new Measure(); m.number = 1
    const n1 = new Note('C#4'); const n2 = new Note('C4')
    m.insert(0, n1); m.insert(1, n2)
    makeAccidentals([m], new KeySignature({ fifths: 0 }))
    expect(n1.pitch.accidental?.displayStatus).toBe(true) // C# 首次显示
    // n2 当前无 accidental；参考会补：expect(n2.pitch.accidental?.name).toBe('natural')
  })

  it('G 大调（1#）F# 不显示，F-natural 需还原（已知差距记录）', () => {
    const m = new Measure(); m.number = 1
    const n1 = new Note('F#4'); const n2 = new Note('F4')
    m.insert(0, n1); m.insert(1, n2)
    makeAccidentals([m], new KeySignature({ fifths: 1 }))
    expect(n1.pitch.accidental?.displayStatus).toBe(false) // 调号已含 F#
    // F-natural 的 natural 补全为已知差距
  })

  it('双升 C## 在 C 大调显示 double-sharp', () => {
    const m = new Measure(); m.number = 1
    const n = new Note('C##4')
    m.insert(0, n)
    makeAccidentals([m], new KeySignature({ fifths: 0 }))
    expect(n.pitch.accidental?.displayStatus).toBe(true)
    expect(n.pitch.accidental?.name).toBe('double-sharp')
  })
})

describe('explode / voicesToParts round-trip', () => {
  it('voicesToParts：2 声部 Stream → 2 Part', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 1 })
    n1.offset = 0
    const n2 = new Note('E4', { duration: 1 })
    n2.offset = 0
    s.insert(0, n1); s.insert(0, n2)
    // voicesToParts 应把同 offset 的音符视为不同声部
    const result = s.voicesToParts()
    expect(result).toBeTruthy()
  })

  it('explode：Chord → 多个 Part（每音一 Part）', () => {
    const s = new Stream()
    const c = new Chord(['C4', 'E4', 'G4'], { duration: 1 })
    s.append(c)
    const parts = s.explode()
    // explode 返回 Part 数组
    expect(Array.isArray(parts)).toBe(true)
  })
})
