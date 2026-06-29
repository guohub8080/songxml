import { describe, it, expect } from 'vitest'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * 端到端产物验证（disablePadding 模式对齐参考行为）。
 * 这些 case 都先用 Python 生成参考，再用 TS 生成，逐音对照确认一致后固化。
 */

describe('和弦跨小节 tie', () => {
  it('和弦跨小节时每个声部都加 tie start/stop', () => {
    const s = new Score({ title: 'Chord Cross' })
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Chord(['C4', 'E4', 'G4'], { duration: 1 }))
    p.append(new Chord(['C4', 'E4', 'G4'], { duration: 5 }))
    s.append(p)
    const xml = s.toMusicXML({ disablePadding: true })
    // m1 第二个和弦（dotted-half）每个声部 tie=start
    // m2 和弦每个声部 tie=stop
    const m1 = (xml.match(/<measure[^>]*>[\s\S]*?<\/measure>/g) ?? [])[0]
    const m2 = (xml.match(/<measure[^>]*>[\s\S]*?<\/measure>/g) ?? [])[1]
    // m1 第二个和弦每个声部 tie=start：3 个 <tie> 标签（C/E/G 各一）
    const m1Ties = (m1.match(/<tie /g) ?? []).length
    expect(m1Ties).toBe(3)
    // m2 和弦每个声部 tie=stop：3 个 <tie> 标签
    const m2Ties = (m2.match(/<tie /g) ?? []).length
    expect(m2Ties).toBe(3)
  })
})

describe('非 4/4 拍号多 measure', () => {
  it('5/4 拍号下多 measure 的 barDuration 正确（非默认 4/4）', () => {
    const s = new Score({ title: '5/4' })
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 5, beatType: 4 }))
    // C4(2)+D4(1)+E4(1)+F4(1) = m1(5拍), G4(5) = m2(5拍)
    p.append(new Note('C4', { duration: 2 }))
    p.append(new Note('D4', { duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    p.append(new Note('F4', { duration: 1 }))
    p.append(new Note('G4', { duration: 5 }))
    s.append(p)
    const xml = s.toMusicXML({ disablePadding: true })
    const measures = xml.match(/<measure[^>]*>[\s\S]*?<\/measure>/g) ?? []
    // 应正好 2 个 measure（各 5 拍），不是 3 个（曾因 barDuration 退回 4 导致多切）
    expect(measures.length).toBe(2)
    // m2 应只含 G4（half，5拍 = whole? 不，5/4 下 5 拍 = whole+dotted? 实际参考输出）
    // 关键：m2 不该有额外的 rest（barDuration 错误时 G4 被切成 m2+m3）
    expect(measures[1]).toContain('G')
  })

  it('3/4 拍号多 measure', () => {
    const s = new Score({ title: '3/4' })
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 3, beatType: 4 }))
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('D4', { duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    p.append(new Note('F4', { duration: 3 }))
    s.append(p)
    const xml = s.toMusicXML({ disablePadding: true })
    const measures = xml.match(/<measure[^>]*>[\s\S]*?<\/measure>/g) ?? []
    expect(measures.length).toBe(2)
  })
})

describe('五连音 type', () => {
  it('1/5 quarter 推断为 5/4 连音基于 16th（非 5/2 基于 eighth）', () => {
    const s = new Score({ title: 'Quintuplet' })
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    for (let i = 0; i < 5; i++) {
      p.append(new Note('C4', { duration: 1 / 5 }))
    }
    p.append(new Note('A4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML({ disablePadding: true })
    // py：5连音 type=16th，normal-notes=4
    expect(xml).toContain('<type>16th</type>')
    expect(xml).toContain('<normal-notes>4</normal-notes>')
    expect(xml).toContain('<actual-notes>5</actual-notes>')
  })
})

describe('多声部不等长补齐', () => {
  it('短 part 补到长 part 的结束点（全休止 measure）', () => {
    const s = new Score({ title: 'Unequal' })
    const p1 = new Part({ id: 'P1' })
    p1.append(new TimeSignature({ beats: 4, beatType: 4 }))
    for (const n of ['C5', 'D5', 'E5', 'F5']) p1.append(new Note(n, { duration: 1 }))
    p1.append(new Note('G5', { duration: 2 }))
    const p2 = new Part({ id: 'P2' })
    p2.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p2.append(new Note('C3', { duration: 2 }))
    p2.append(new Note('G3', { duration: 2 }))
    s.append(p1)
    s.append(p2)
    const xml = s.toMusicXML({ disablePadding: true })
    // part2 应补到 part1 的长度（6 拍 = m1 4拍 + m2 2拍）
    const parts = xml.match(/<part[^>]*>[\s\S]*?<\/part>/g) ?? []
    expect(parts.length).toBe(2)
    const part2Measures = (parts[1].match(/<measure/g) ?? []).length
    expect(part2Measures).toBe(2)  // part2 补了 m2（全休止）
  })
})
