import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Chord } from '@engine/chord/Chord'
import { Pitch } from '@engine/pitch/Pitch'

describe('Stream 深化: offset 查询方法', () => {
  it('getElementAtOrBefore', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    s.append(new Note('E4', { duration: 1 }))
    expect(s.getElementAtOrBefore(0).pitch.step).toBe('C')
    expect(s.getElementAtOrBefore(0.5).pitch.step).toBe('C')
    expect(s.getElementAtOrBefore(1).pitch.step).toBe('D')
    expect(s.getElementAtOrBefore(2).pitch.step).toBe('E')
    expect(s.getElementAtOrBefore(3).pitch.step).toBe('E') // E 起于 2，仍是最接近的
    expect(s.getElementAtOrBefore(10).pitch.step).toBe('E') // 超出范围仍返回最后一个
  })

  it('getElementAtOrAfter', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    s.append(new Note('E4', { duration: 1 }))
    expect(s.getElementAtOrAfter(0).pitch.step).toBe('C')
    expect(s.getElementAtOrAfter(0.5).pitch.step).toBe('D')
    expect(s.getElementAtOrAfter(1).pitch.step).toBe('D')
    expect(s.getElementAtOrAfter(2).pitch.step).toBe('E')
    expect(s.getElementAtOrAfter(3)).toBeUndefined()
  })

  it('getOffsetByElement', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 1 })
    const n2 = new Note('D4', { duration: 1 })
    s.append(n1)
    s.append(n2)
    expect(s.getOffsetByElement(n1)).toBe(0)
    expect(s.getOffsetByElement(n2)).toBe(1)
  })

  it('getElementsByClassName（字符串类名）', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Rest({ duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    expect(s.getElementsByClassName('Note').length).toBe(2)
    expect(s.getElementsByClassName('Rest').length).toBe(1)
  })
})

describe('Stream 深化: pitches 属性', () => {
  it('从 Note 和 Chord 提取所有 Pitch', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Chord(['E4', 'G4', 'C5'], { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    const pitches = s.pitches
    expect(pitches.length).toBe(5) // C4 + E4,G4,C5 + D4
    expect(pitches[0].nameWithOctave).toBe('C4')
    expect(pitches[1].nameWithOctave).toBe('E4')
    expect(pitches[2].nameWithOctave).toBe('G4')
    expect(pitches[3].nameWithOctave).toBe('C5')
    expect(pitches[4].nameWithOctave).toBe('D4')
  })
})

describe('Stream 深化: transpose', () => {
  it('inPlace=true 原地移调', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    s.transpose(2, true) // 上行大二度
    expect(s.notes[0].pitch.midi).toBe(62) // D4
    expect(s.notes[1].pitch.midi).toBe(64) // E4
  })

  it('inPlace=false 返回新 Stream，不修改原', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    const s2 = s.transpose(5, false) // 上行纯四度
    expect(s.notes[0].pitch.midi).toBe(60) // 原始不变
    expect(s2.notes[0].pitch.midi).toBe(65) // F4
    // 确认是独立对象
    expect(s.notes[0]).not.toBe(s2.notes[0])
  })

  it('对 Chord 也移调', () => {
    const s = new Stream()
    s.append(new Chord(['C4', 'E4', 'G4'], { duration: 1 }))
    s.transpose(2, true)
    const chord = s.notes[0] as unknown as Chord
    expect(chord.pitches[0].midi).toBe(62) // D4
    expect(chord.pitches[1].midi).toBe(66) // F#4
    expect(chord.pitches[2].midi).toBe(69) // A4
  })
})

describe('Stream 深化: clone', () => {
  it('深拷贝元素，彼此独立', () => {
    const s = new Stream()
    const n = new Note('C4', { duration: 1 })
    s.append(n)
    const s2 = s.clone()
    // 修改克隆不影响原
    s2.notes[0].pitch.transpose(2, true)
    expect(s.notes[0].pitch.midi).toBe(60) // 原始不变
    expect(s2.notes[0].pitch.midi).toBe(62)
    // 确认是不同对象
    expect(s.notes[0]).not.toBe(s2.notes[0])
  })
})

describe('Pitch.transpose', () => {
  it('非原地返回新 Pitch', () => {
    const p = new Pitch('C4')
    const p2 = p.transpose(7) // 上行纯五度
    expect(p.midi).toBe(60) // 原始不变
    expect(p2.midi).toBe(67) // G4
  })

  it('原地修改', () => {
    const p = new Pitch('C4')
    p.transpose(-2, true) // 下行大二度
    expect(p.midi).toBe(58) // Bb3
  })
})
