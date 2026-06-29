import { describe, it, expect } from 'vitest'
import { Chord } from '@engine/chord/Chord'
import { Pitch } from '@engine/pitch/Pitch'

/**
 * Chord 分析（root/inversion/quality/bass）。
 */

describe('Chord 分析', () => {
  // py: Chord('C E G').root() = C, .bass() = C, .inversion() = 0, .quality = 'major'
  it('C major: root=C, bass=C, inversion=0, quality=major', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    expect(c.root()?.nameWithOctave).toBe('C4')
    expect(c.bass()?.nameWithOctave).toBe('C4')
    expect(c.inversion).toBe(0)
    expect(c.quality).toBe('major')
  })

  it('A minor: root=A, quality=minor', () => {
    const c = new Chord(['A4', 'C5', 'E5'])
    expect(c.root()?.nameWithOctave).toBe('A4')
    expect(c.quality).toBe('minor')
  })

  it('G7 (G B D F): root=G, quality=major (dominant 7th)', () => {
    const c = new Chord(['G4', 'B4', 'D5', 'F5'])
    expect(c.root()?.nameWithOctave).toBe('G4')
    // py: quality for dominant 7th is 'major'
    expect(c.quality).toBe('major')
  })

  it('First inversion C/E: bass=E, inversion=1', () => {
    const c = new Chord(['E4', 'G4', 'C5'])
    expect(c.bass()?.nameWithOctave).toBe('E4')
    expect(c.inversion).toBe(1)
    expect(c.root()?.nameWithOctave).toBe('C5')
  })

  it('Second inversion C/G: bass=G, inversion=2', () => {
    const c = new Chord(['G4', 'C5', 'E5'])
    expect(c.bass()?.nameWithOctave).toBe('G4')
    expect(c.inversion).toBe(2)
    expect(c.root()?.nameWithOctave).toBe('C5')
  })

  it('Diminished triad: quality=diminished', () => {
    const c = new Chord(['B4', 'D5', 'F5'])
    expect(c.quality).toBe('diminished')
  })

  it('Augmented triad: quality=augmented', () => {
    const c = new Chord(['C4', 'E4', 'G#4'])
    expect(c.quality).toBe('augmented')
  })

  it('Sus4 chord (C F G): root=F', () => {
    // py: Chord('C4 F4 G4').root() = F4 (sus4 的 root 算法与常规三和弦不同)
    const c = new Chord(['C4', 'F4', 'G4'])
    expect(c.root()?.nameWithOctave).toBe('F4')
  })
})
