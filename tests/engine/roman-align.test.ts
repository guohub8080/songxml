import { describe, it, expect } from 'vitest'
import { RomanNumeral } from '@engine/roman/RomanNumeral'
import { Key } from '@engine/key/KeySignature'

/**
 * RomanNumeral 对照验证。
 */

describe('RomanNumeral  — C 大调', () => {
  const keyC = new Key({ tonic: 'C', mode: 'major' })

  it('I: root=C, quality=major, degree=1', () => {
    const rn = new RomanNumeral('I', keyC)
    expect(rn.root()?.step).toBe('C')
    expect(rn.quality).toBe('major')
    expect(rn.scaleDegree).toBe(1)
    expect(rn.figure).toBe('I')
  })

  it('IV: root=F, quality=major, degree=4', () => {
    const rn = new RomanNumeral('IV', keyC)
    expect(rn.root()?.step).toBe('F')
    expect(rn.quality).toBe('major')
    expect(rn.scaleDegree).toBe(4)
  })

  it('V: root=G, quality=major, degree=5', () => {
    const rn = new RomanNumeral('V', keyC)
    expect(rn.root()?.step).toBe('G')
    expect(rn.quality).toBe('major')
    expect(rn.scaleDegree).toBe(5)
  })

  it('vi: root=A, quality=minor, degree=6', () => {
    const rn = new RomanNumeral('vi', keyC)
    expect(rn.root()?.step).toBe('A')
    expect(rn.quality).toBe('minor')
    expect(rn.scaleDegree).toBe(6)
  })

  it('ii: root=D, quality=minor, degree=2', () => {
    const rn = new RomanNumeral('ii', keyC)
    expect(rn.root()?.step).toBe('D')
    expect(rn.quality).toBe('minor')
    expect(rn.scaleDegree).toBe(2)
  })

  it('V7: root=G, quality=major, degree=5 (7th chord)', () => {
    const rn = new RomanNumeral('V7', keyC)
    expect(rn.root()?.step).toBe('G')
    expect(rn.scaleDegree).toBe(5)
    // V7 has 4 pitches (G-B-D-F)
    expect(rn.pitches.length).toBe(4)
  })

  it('I6: first inversion, root=C', () => {
    const rn = new RomanNumeral('I6', keyC)
    expect(rn.root()?.step).toBe('C')
    expect(rn.inversion).toBe(1)
  })
})

describe('RomanNumeral  — A 小调', () => {
  const keyAm = new Key({ tonic: 'A', mode: 'minor' })

  it('i: root=A, quality=minor', () => {
    const rn = new RomanNumeral('i', keyAm)
    expect(rn.root()?.step).toBe('A')
    expect(rn.quality).toBe('minor')
  })

  it('iv: root=D, quality=minor', () => {
    const rn = new RomanNumeral('iv', keyAm)
    expect(rn.root()?.step).toBe('D')
    expect(rn.quality).toBe('minor')
  })

  it('V: root=E, quality=major (harmonic minor)', () => {
    const rn = new RomanNumeral('V', keyAm)
    expect(rn.root()?.step).toBe('E')
    expect(rn.quality).toBe('major')
  })

  it('V7: root=E, quality=major', () => {
    const rn = new RomanNumeral('V7', keyAm)
    expect(rn.root()?.step).toBe('E')
    expect(rn.quality).toBe('major')
  })
})

describe('Key.getScale', () => {
  it('C major scale', () => {
    const k = new Key({ tonic: 'C', mode: 'major' })
    const scale = k.getScale()
    // py 从 C4 开始
    expect(scale.pitches[0].nameWithOctave).toBe('C4')
    expect(scale.pitches[7].nameWithOctave).toBe('C5')
  })

  it('D major scale has F# and C#', () => {
    const k = new Key({ tonic: 'D', mode: 'major' })
    const scale = k.getScale()
    expect(scale.pitches[0].nameWithOctave).toBe('D4')
    expect(scale.pitches[2].nameWithOctave).toBe('F#4')
    expect(scale.pitches[6].nameWithOctave).toBe('C#5')
  })
})
