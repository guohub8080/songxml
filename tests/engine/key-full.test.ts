import { describe, it, expect } from 'vitest'
import { KeySignature, Key, KeyException } from '@engine/key/KeySignature'
import { Pitch } from '@engine/pitch/Pitch'

describe('KeySignature 补全', () => {
  it('sharps 别名', () => {
    expect(new KeySignature({ fifths: 3 }).sharps).toBe(3)
    expect(new KeySignature({ fifths: -2 }).sharps).toBe(-2)
  })

  it('alteredPitches 3 sharps', () => {
    const ks = new KeySignature({ fifths: 3 })
    const ap = ks.alteredPitches
    expect(ap.length).toBe(3)
    expect(ap[0].step).toBe('F')
    expect(ap[0].alter).toBe(1)
    expect(ap[1].step).toBe('C')
    expect(ap[2].step).toBe('G')
  })

  it('alteredPitches -3 flats', () => {
    const ks = new KeySignature({ fifths: -3 })
    const ap = ks.alteredPitches
    expect(ap.length).toBe(3)
    expect(ap[0].step).toBe('B')
    expect(ap[0].alter).toBe(-1)
    expect(ap[1].step).toBe('E')
    expect(ap[2].step).toBe('A')
  })

  it('alteredPitches 0', () => {
    const ks = new KeySignature({ fifths: 0 })
    expect(ks.alteredPitches).toEqual([])
  })

  it('alteredPitches 自定义', () => {
    const ks = new KeySignature({ fifths: 0 })
    ks.alteredPitches = [new Pitch('F#'), new Pitch('B-')]
    expect(ks.alteredPitches.length).toBe(2)
  })

  it('asKey major', () => {
    const ks = new KeySignature({ fifths: 2 })
    const k = ks.asKey()
    expect(k).toBeInstanceOf(Key)
    expect(k.mode).toBe('major')
    expect(k.tonic).toBe('D')
  })

  it('asKey minor', () => {
    const ks = new KeySignature({ fifths: 2 })
    const k = ks.asKey('minor')
    expect(k.mode).toBe('minor')
  })

  it('_reprInternal', () => {
    expect(new KeySignature({ fifths: 2 }).toString()).toContain('sharps')
    expect(new KeySignature({ fifths: 0 }).toString()).toContain('no sharps')
    expect(new KeySignature({ fifths: -3 }).toString()).toContain('flats')
  })
})

describe('Key 补全', () => {
  it('tonicPitchNameWithCase major', () => {
    const k = new Key({ tonic: 'D', mode: 'major' })
    expect(k.tonicPitchNameWithCase).toBe('D')
  })

  it('tonicPitchNameWithCase minor', () => {
    const k = new Key({ tonic: 'A', mode: 'minor' })
    expect(k.tonicPitchNameWithCase).toBe('a')
  })

  it('relative: D major → b minor', () => {
    const k = new Key({ tonic: 'D', mode: 'major' })
    const rel = k.relative
    expect(rel.mode).toBe('minor')
  })

  it('relative: A minor → C major', () => {
    const k = new Key({ tonic: 'A', mode: 'minor' })
    const rel = k.relative
    expect(rel.mode).toBe('major')
  })

  it('toString', () => {
    expect(new Key({ tonic: 'D', mode: 'major' }).toString()).toBe('D major')
    expect(new Key({ tonic: 'A', mode: 'minor' }).toString()).toBe('a minor')
  })

  it('equals', () => {
    const k1 = new Key({ tonic: 'D', mode: 'major' })
    const k2 = new Key({ tonic: 'D', mode: 'major' })
    const k3 = new Key({ tonic: 'A', mode: 'minor' })
    expect(k1.equals(k2)).toBe(true)
    expect(k1.equals(k3)).toBe(false)
  })
})
