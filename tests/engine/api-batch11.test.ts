import { describe, it, expect } from 'vitest'
import { Pitch } from '@engine/pitch/Pitch'
import { Accidental } from '@engine/pitch/Accidental'
import { Duration } from '@engine/duration/Duration'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Chord } from '@engine/chord/Chord'
import { Stream } from '@engine/stream/base'
import { Score, Part } from '@engine/stream/Score'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { KeySignature, Key } from '@engine/key/KeySignature'
import { TrebleClef, BassClef } from '@engine/clef/Clef'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { Dynamic } from '@engine/dynamics/Dynamic'
import { Beam, Beams } from '@engine/beam/Beam'
import { Lyric } from '@engine/note/Lyric'
import { Interval } from '@engine/interval/Interval'
import { RomanNumeral } from '@engine/roman/RomanNumeral'

describe('Pitch 扩展属性', () => {
  it('Pitch.ps 精度', () => {
    expect(new Pitch('C4').ps).toBe(60)
    expect(new Pitch('A4').ps).toBe(69)
    expect(new Pitch('C5').ps).toBe(72)
  })
  it('Pitch.midi = ps', () => {
    expect(new Pitch('C4').midi).toBe(60)
    expect(new Pitch('G#4').midi).toBe(68)
  })
  it('Pitch.transpose', () => {
    const p = new Pitch('C4')
    p.transpose(7, true)
    expect(p.nameWithOctave).toBe('G4')
  })
  it('Pitch.clone 独立', () => {
    const p1 = new Pitch('F#4')
    const p2 = p1.clone()
    p2.transpose(1, true)
    expect(p1.nameWithOctave).toBe('F#4')
    expect(p2.nameWithOctave).toBe('G4')
  })
})

describe('Accidental 扩展属性', () => {
  it('listNames 包含 sharp/flat/natural', () => {
    const names = Accidental.listNames()
    expect(names).toContain('sharp')
    expect(names).toContain('flat')
    expect(names).toContain('natural')
  })
  it('isTwelveTone', () => {
    expect(new Accidental('sharp').isTwelveTone()).toBe(true)
    expect(new Accidental('half-sharp').isTwelveTone()).toBe(false)
  })
})

describe('Duration 扩展属性', () => {
  it('whole = type whole, 0 dots', () => {
    const d = new Duration(4)
    expect(d.type).toBe('whole')
    expect(d.dots).toBe(0)
  })
  it('eighth dotted = type eighth, 1 dot', () => {
    const d = new Duration(0.75)
    expect(d.type).toBe('eighth')
    expect(d.dots).toBe(1)
  })
  it('sixteenth = type 16th', () => {
    const d = new Duration(0.25)
    expect(d.type).toBe('16th')
  })
})

describe('Note/Rest 扩展', () => {
  it('Note.pitch accessor', () => {
    const n = new Note('A4', { duration: 1 })
    expect(n.pitch.step).toBe('A')
    expect(n.pitch.octave).toBe(4)
  })
  it('Note with lyrics', () => {
    const n = new Note('C4', { lyric: { text: 'Hel', syllabic: 'begin' } })
    expect(n.lyrics.length).toBe(1)
    expect((n.lyrics[0] as unknown as Lyric).text).toBe('Hel')
  })
  it('Rest.isRest = true', () => {
    const r = new Rest({ duration: 2 })
    expect(r.isRest).toBe(true)
    expect(r.quarterLength).toBe(2)
  })
})

describe('Chord 扩展', () => {
  it('inversion: root position = 0', () => {
    expect(new Chord(['C4', 'E4', 'G4']).inversion).toBe(0)
  })
  it('bass: lowest pitch', () => {
    expect(new Chord(['E4', 'G4', 'C5']).bass()?.nameWithOctave).toBe('E4')
  })
})

describe('Interval 扩展', () => {
  it('P1 unison', () => {
    const iv = new Interval('P1')
    expect(iv.semitones).toBe(0)
    expect(iv.niceName).toBe('Perfect Unison')
  })
  it('m2 = 1 semitone', () => {
    const iv = new Interval('m2')
    expect(iv.semitones).toBe(1)
  })
  it('A4 tritone', () => {
    const iv = new Interval('A4')
    expect(iv.semitones).toBe(6)
    expect(iv.intervalClass).toBe(6)
  })
})

describe('RomanNumeral 扩展', () => {
  it('V7 in C: scaleDegree=5', () => {
    const key = new Key({ tonic: 'C', mode: 'major' })
    const rn = new RomanNumeral('V7', key)
    expect(rn.scaleDegree).toBe(5)
    expect(rn.figure).toBe('V7')
  })
})

describe('Stream 扩展方法', () => {
  it('getElementsByClass(Note)', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    s.append(new Rest({ duration: 1 }))
    const notes = s.getElementsByClass('Note')
    expect(notes.length).toBe(2)
  })
  it('getElementsByClass(Rest)', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Rest({ duration: 1 }))
    const rests = s.getElementsByClass('Rest')
    expect(rests.length).toBe(1)
  })
})

describe('KeySignature 扩展', () => {
  it('sharps getter', () => {
    expect(new KeySignature({ fifths: 3 }).sharps).toBe(3)
    expect(new KeySignature({ fifths: -2 }).sharps).toBe(-2)
  })
})

describe('TimeSignature 扩展', () => {
  it('beatDuration', () => {
    const ts = new TimeSignature({ beats: 6, beatType: 8 })
    expect(ts.beatDuration.quarterLength.toNumber()).toBe(1.5) // dotted quarter (compound)
  })
})

describe('MetronomeMark 扩展', () => {
  it('numberSounding', () => {
    const mm = new MetronomeMark({ number: 120 })
    expect(mm.number).toBe(120)
  })
})
