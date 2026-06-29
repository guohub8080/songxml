import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Voice, Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'

/**
 * Voice 多声部测试（对照 stream.Voice / base.py makeVoices）。
 */

describe('Voice 容器', () => {
  it('Voice 是 Stream 子类，classSortOrder=5', () => {
    const v = new Voice(1)
    expect(v).toBeInstanceOf(Stream)
    expect(v.classSortOrder).toBe(5)
    expect(v.classes).toContain('Voice')
    expect(v.classes).toContain('Stream')
  })

  it('voiceNumber 与 id 一致', () => {
    const v = new Voice(2)
    expect(v.voiceNumber).toBe(2)
    expect(v.id).toBe('2')
  })

  it('Voice 可作为容器容纳音符', () => {
    const v = new Voice(1)
    v.append(new Note('C4', { duration: 1 }))
    v.append(new Note('D4', { duration: 1 }))
    expect(v.elements.length).toBe(2)
  })

  it('可放入 Measure 作为子声部', () => {
    const m = new Measure()
    const v1 = new Voice(1)
    v1.append(new Note('C4', { duration: 1 }))
    const v2 = new Voice(2)
    v2.append(new Note('E4', { duration: 1 }))
    m.append(v1 as never)
    m.append(v2 as never)
    expect(m.voices.length).toBe(2)
    expect(m.hasVoices()).toBe(true)
  })
})

describe('Stream.makeVoices（创建真实 Voice 实例 + fillGaps）', () => {
  it('按 voice 属性分组为 Voice 实例', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 1 })
    ;(n1 as unknown as { voice: number }).voice = 1
    const n2 = new Note('E4', { duration: 1 })
    ;(n2 as unknown as { voice: number }).voice = 2
    s.append(n1)
    s.append(n2)
    const result = s.makeVoices()
    // 结果含 2 个 Voice
    const voices = result.voices
    expect(voices.length).toBe(2)
    expect(voices.every(v => v.classes.includes('Voice'))).toBe(true)
  })

  it('fillGaps=true 用 Rest 填充声部空隙', () => {
    const s = new Stream()
    // 声部1：offset 0 的音符（ql=1）+ offset 2 的音符（中间有 1 拍空隙）
    const n1 = new Note('C4', { duration: 1 })
    ;(n1 as unknown as { voice: number }).voice = 1
    const n2 = new Note('D4', { duration: 1 })
    ;(n2 as unknown as { voice: number }).voice = 1
    const n3 = new Note('E4', { duration: 1 })
    ;(n3 as unknown as { voice: number }).voice = 2
    // 用 insert 显式指定 offset 制造空隙（append 会按 highestTime 紧排）
    s.insert(0, n1 as never)
    s.insert(2, n2 as never)
    s.insert(0, n3 as never)
    const result = s.makeVoices(false, true)
    const voice1 = result.voices.find(v => (v as Voice).voiceNumber === 1) as Voice
    // 声部1应有 3 个元素：n1 + 补的 Rest(1拍) + n2
    expect(voice1.elements.length).toBe(3)
    expect(voice1.elements.some(e => e.classes.includes('Rest'))).toBe(true)
  })

  it('单声部（无 voice 差异）不创建 Voice', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    const result = s.makeVoices()
    expect(result.voices.length).toBe(0)
  })
})
