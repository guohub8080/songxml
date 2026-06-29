import { describe, it, expect } from 'vitest'
import { Metadata } from '@engine/metadata'
import { Repeat } from '@engine/bar/Repeat'

/**
 * metadata + bar 补全测试。
 * 期望值对照 Python 实测：
 *   md.composer='Bach' → md.composers == ('Bach',)
 *   md.lyricist='Goethe' → md.lyricists == ('Goethe',)
 *   md.opusNumber='BWV 1007' → md.opusNumber == 'BWV 1007'
 *   Repeat('end', times=3).getTextExpression() == '3x'
 *   Repeat('start').getTextExpression() == 'Nonex'
 */
describe('Metadata: 补全字段（对照 py）', () => {
  it('composers 返回数组', () => {
    const md = new Metadata({ composer: 'Bach' })
    expect(md.composers).toEqual(['Bach'])
  })
  it('lyricists 返回数组', () => {
    const md = new Metadata({ lyricist: 'Goethe' })
    expect(md.lyricists).toEqual(['Goethe'])
  })
  it('opusNumber', () => {
    const md = new Metadata()
    md.opusNumber = 'BWV 1007'
    expect(md.opusNumber).toBe('BWV 1007')
  })
  it('librettist', () => {
    const md = new Metadata()
    md.librettist = 'Da Ponte'
    expect(md.librettist).toBe('Da Ponte')
    expect(md.librettists).toEqual(['Da Ponte'])
  })
  it('alternativeTitle', () => {
    const md = new Metadata()
    md.alternativeTitle = 'Alt'
    expect(md.alternativeTitle).toBe('Alt')
  })
  it('number', () => {
    const md = new Metadata()
    md.number = '3'
    expect(md.number).toBe('3')
  })
  it('software', () => {
    const md = new Metadata()
    expect(md.software.length).toBeGreaterThanOrEqual(1)
  })
  it('bestTitle 优先 title', () => {
    const md = new Metadata({ title: 'T', movementName: 'M' })
    expect(md.bestTitle).toBe('T')
  })
  it('all() 返回所有值', () => {
    const md = new Metadata({ title: 'Foo', composer: 'Bar' })
    const all = md.all()
    expect(all).toContain('Foo')
    expect(all).toContain('Bar')
  })
  it('search() 返回匹配字段名', () => {
    const md = new Metadata({ title: 'Foo' })
    expect(md.search('Foo')).toContain('title')
  })
})

describe('Repeat.getTextExpression（对照 py）', () => {
  it("end times=3 → '3x'", () => {
    const r = new Repeat('end', { times: 3 })
    expect(r.getTextExpression()).toBe('3x')
  })
  it("start → 'Nonex'（times 为 None）", () => {
    const r = new Repeat('start')
    expect(r.getTextExpression()).toBe('Nonex')
  })
  it("自定义 prefix/postfix", () => {
    const r = new Repeat('end', { times: 2 })
    expect(r.getTextExpression('repeat ', ' times')).toBe('repeat 2 times')
  })
})
