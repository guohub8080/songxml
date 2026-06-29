import { describe, it, expect } from 'vitest'
import { Pitch } from '@engine/pitch/Pitch'
import { Accidental } from '@engine/pitch/Accidental'

/**
 * Pitch 补全测试（对照 pitch.py）：
 * accidental 属性 + 等音转换族 + frequency。
 */
describe('Pitch: accidental 属性（对照 pitch.py:2197）', () => {
  it('无 alter → undefined', () => {
    expect(new Pitch('C4').accidental).toBeUndefined()
  })
  it('alter=1 → Accidental sharp', () => {
    const a = new Pitch('C#4').accidental!
    expect(a).toBeInstanceOf(Accidental)
    expect(a.name).toBe('sharp')
    expect(a.alter).toBe(1)
  })
  it('alter=-1 → Accidental flat', () => {
    const a = new Pitch('B-4').accidental!
    expect(a.name).toBe('flat')
    expect(a.alter).toBe(-1)
  })
  it('setter 从 Accidental 对象', () => {
    const p = new Pitch('C4')
    p.accidental = new Accidental('sharp')
    expect(p.alter).toBe(1)
  })
  it('setter 从字符串', () => {
    const p = new Pitch('C4')
    p.accidental = 'flat'
    expect(p.alter).toBe(-1)
  })
  it('setter 从 undefined 清空', () => {
    const p = new Pitch('C#4')
    p.accidental = undefined
    expect(p.alter).toBeUndefined()
  })
})

describe('Pitch: frequency（对照 pitch.py:3486）', () => {
  it('A4 = 440Hz', () => {
    expect(new Pitch('A4').frequency).toBeCloseTo(440, 1)
  })
  it('A5 = 880Hz', () => {
    expect(new Pitch('A5').frequency).toBeCloseTo(880, 1)
  })
  it('A3 = 220Hz', () => {
    expect(new Pitch('A3').frequency).toBeCloseTo(220, 1)
  })
  it('C4 ≈ 261.63Hz', () => {
    expect(new Pitch('C4').frequency).toBeCloseTo(261.63, 0)
  })
  it('freq440 同 frequency', () => {
    const p = new Pitch('C4')
    expect(p.freq440).toBeCloseTo(p.frequency, 5)
  })
})

describe('Pitch: isEnharmonic（对照 pitch.py:3901）', () => {
  it('C# 与 D- 等音', () => {
    expect(new Pitch('C#3').isEnharmonic(new Pitch('D-3'))).toBe(true)
    expect(new Pitch('D-3').isEnharmonic(new Pitch('C#3'))).toBe(true)
  })
  it('C# 与 D# 不等音', () => {
    expect(new Pitch('C#3').isEnharmonic(new Pitch('D#3'))).toBe(false)
  })
  it('自身等音', () => {
    const p = new Pitch('C4')
    expect(p.isEnharmonic(p)).toBe(true)
  })
  it('不同八度不等音（除非 octaveless）', () => {
    expect(new Pitch('C#4').isEnharmonic(new Pitch('D-5'))).toBe(false)
  })
  it('B#3 与 C4 等音（不同八度号但等音）', () => {
    expect(new Pitch('C4').isEnharmonic(new Pitch('B#3'))).toBe(true)
  })
})

describe('Pitch: getHigherEnharmonic（对照 pitch.py:4056）', () => {
  it('C#3 → D-3', () => {
    expect(new Pitch('C#3').getHigherEnharmonic()?.nameWithOctave).toBe('D-3')
  })
  it('ps 保持不变', () => {
    const p = new Pitch('C#3')
    expect(p.getHigherEnharmonic()?.ps).toBe(p.ps)
  })
  it('B3 → C-4（跨八度等音，ps 不变）', () => {
    const b3 = new Pitch('B3')
    const h = b3.getHigherEnharmonic()
    expect(h?.ps).toBe(b3.ps)  // 等音：ps 必须相同
    expect(h?.nameWithOctave).toBe('C-4')
  })
})

describe('Pitch: getLowerEnharmonic', () => {
  it('D-3 → C#3', () => {
    expect(new Pitch('D-3').getLowerEnharmonic()?.nameWithOctave).toBe('C#3')
  })
  it('ps 保持不变', () => {
    const p = new Pitch('D-3')
    expect(p.getLowerEnharmonic()?.ps).toBe(p.ps)
  })
})

describe('Pitch: getEnharmonic / simplifyEnharmonic', () => {
  it('getEnharmonic 选 |alter| 更小的拼写', () => {
    // D-- 等音 C，应简化到 C
    expect(new Pitch('D--3').getEnharmonic()?.nameWithOctave).toBe('C3')
  })
  it('simplifyEnharmonic 同 getEnharmonic', () => {
    expect(new Pitch('D--3').simplifyEnharmonic()?.nameWithOctave).toBe('C3')
  })
  it('C# 与 D- 的 alter 绝对值相等，getEnharmonic 保持原样', () => {
    // 两者 |alter|=1，无更简拼写
    const e = new Pitch('C#3').getEnharmonic()
    expect(e?.nameWithOctave).toBe('C#3')
  })
})
