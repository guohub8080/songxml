import { describe, it, expect } from 'vitest'
import { Score } from '@engine/stream/Score'
import { Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'

/**
 * 区3-续：base.write() 委托 converter（注册表注入解循环依赖）。
 *
 * 对照 base.py write：findFormat → subConverter → write，支持 musicxml/midi + fp。
 */
describe('base.write 委托 converter（对照 base.py write）', () => {
  it('write(musicxml) → XML 字符串（经 converter 调度）', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const xml = s.write('musicxml')
    expect(typeof xml).toBe('string')
    expect(xml as string).toContain('<score-partwise')
  })

  it('write(midi) → MIDI 字节（经 converter，不再抛错）', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const midi = s.write('midi')
    expect(midi).toBeInstanceOf(Uint8Array)
    expect((midi as Uint8Array).length).toBeGreaterThan(0)
  })

  it('write 默认 musicxml', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const xml = s.write()
    expect(xml as string).toContain('<score-partwise')
  })

  it('show 返回字符串视图', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const shown = s.show()
    expect(typeof shown).toBe('string')
    expect(shown).toContain('<score-partwise')
  })
})
