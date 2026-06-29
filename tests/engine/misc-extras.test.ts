import { describe, it, expect } from 'vitest'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { Spiccato } from '@engine/articulations'
import { Unpitched } from '@engine/note/Unpitched'
import { Note } from '@engine/note/Note'
import { Stream } from '@engine/stream/base'
import { assembleLyrics, assembleAllLyrics, TextException } from '@engine/text'
import { Lyric } from '@engine/note/Lyric'

/**
 * tempo/articulations/note/text 补全测试。
 * 期望值对照 Python 实测（/tempo_metadata_text_verify.py）：
 *   mm=MetronomeMark(120): secondsPerQuarter→0.5, durationToSeconds(2)→1.0
 *   Spiccato: lengthShift→0.7, volumeShift→0.1
 *   Unpitched(): displayStep→'B', displayOctave→4
 *   assembleLyrics([hel(begin),lo(end)])→'hello'
 */
describe('MetronomeMark: 时间方法（对照 py）', () => {
  it('secondsPerQuarter 120 → 0.5', () => {
    expect(new MetronomeMark({ number: 120 }).secondsPerQuarter()).toBe(0.5)
  })
  it('durationToSeconds(2.0) 120 → 1.0', () => {
    expect(new MetronomeMark({ number: 120 }).durationToSeconds(2.0)).toBe(1.0)
  })
  it('secondsToDuration(1.0) 120 → 2.0', () => {
    const d = new MetronomeMark({ number: 120 }).secondsToDuration(1.0)
    expect(d.quarterLength.toNumber()).toBe(2.0)
  })
  it('getEquivalentByReferent', () => {
    expect(new MetronomeMark({ number: 120 }).getEquivalentByReferent()).toBe(120)
  })
  it('getTextExpression 返回文字（非 None）', () => {
    // MetronomeMark(120) 自动推导 text='allegro'
    const te = new MetronomeMark({ number: 120 }).getTextExpression()
    expect(te).toBeDefined()
    expect(typeof te).toBe('string')
  })
})

describe('Spiccato（对照 py: lengthShift→0.7, volumeShift→0.1）', () => {
  it('lengthShift = 0.7', () => {
    expect(new Spiccato().lengthShift).toBe(0.7)
  })
  it('volumeShift = 0.1', () => {
    expect(new Spiccato().volumeShift).toBe(0.1)
  })
})

describe('Unpitched（对照 py: displayStep→B, displayOctave→4）', () => {
  it('默认 displayStep=B, displayOctave=4', () => {
    const u = new Unpitched()
    expect(u.displayStep).toBe('B')
    expect(u.displayOctave).toBe(4)
  })
  it('指定 displayStep', () => {
    const u = new Unpitched('C')
    expect(u.displayStep).toBe('C')
  })
  it('duration 默认 1', () => {
    expect(new Unpitched().quarterLength).toBe(1)
  })
})

describe('assembleLyrics（对照 py: [hel,lo]→hello）', () => {
  it('begin+end 拼接', () => {
    const s = new Stream()
    const n1 = new Note('C4'); n1.lyrics = [new Lyric({ text: 'hel', syllabic: 'begin' })]
    const n2 = new Note('D4'); n2.lyrics = [new Lyric({ text: 'lo', syllabic: 'end' })]
    s.append(n1); s.append(n2)
    expect(assembleLyrics(s)).toBe('hello')
  })
  it('无歌词返回空', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(assembleLyrics(s)).toBe('')
  })
  it('single 音节间加空格', () => {
    const s = new Stream()
    const n1 = new Note('C4'); n1.lyrics = [new Lyric({ text: 'hi', syllabic: 'single' })]
    const n2 = new Note('D4'); n2.lyrics = [new Lyric({ text: 'there', syllabic: 'single' })]
    s.append(n1); s.append(n2)
    expect(assembleLyrics(s)).toBe('hi there')
  })
})

describe('TextException', () => {
  it('可构造', () => {
    expect(new TextException('test').message).toBe('test')
  })
})

describe('assembleAllLyrics', () => {
  it('返回数组', () => {
    const s = new Stream()
    const n1 = new Note('C4'); n1.lyrics = [new Lyric('hi', { syllabic: 'single' })]
    s.append(n1)
    const result = assembleAllLyrics(s)
    expect(Array.isArray(result)).toBe(true)
    expect(result.length).toBeGreaterThanOrEqual(1)
  })
})
