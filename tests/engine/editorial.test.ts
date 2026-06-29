import { describe, it, expect } from 'vitest'
import { Editorial, Comment } from '@engine/editorial'

describe('Editorial', () => {
  it('设置/获取任意键值', () => {
    const ed = new Editorial()
    ed.set('backgroundHighlight', 'yellow')
    expect(ed.get('backgroundHighlight')).toBe('yellow')
  })

  it('keys 返回所有键', () => {
    const ed = new Editorial()
    ed.set('a', 1)
    ed.set('b', 2)
    expect(ed.keys()).toEqual(['a', 'b'])
  })

  it('预定义列表字段自动初始化为 []', () => {
    const ed = new Editorial()
    expect(ed.get('footnotes')).toEqual([])
    expect(ed.get('comments')).toEqual([])
  })

  it('预定义 None 字段返回 undefined', () => {
    const ed = new Editorial()
    expect(ed.get('ficta')).toBeUndefined()
  })

  it('hasData', () => {
    const ed1 = new Editorial()
    expect(ed1.hasData).toBe(false)
    ed1.set('x', 1)
    expect(ed1.hasData).toBe(true)
  })

  it('delete 删除键', () => {
    const ed = new Editorial()
    ed.set('temp', 42)
    ed.delete('temp')
    expect(ed.get('temp')).toBeUndefined()
  })

  it('delete 不存在的键抛错', () => {
    const ed = new Editorial()
    expect(() => ed.delete('nope')).toThrow()
  })
})

describe('Comment', () => {
  it('构造带 text', () => {
    const c = new Comment('a comment')
    expect(c.text).toBe('a comment')
  })

  it('默认字段', () => {
    const c = new Comment()
    expect(c.isFootnote).toBe(false)
    expect(c.isReference).toBe(false)
    expect(c.levelInformation).toBeUndefined()
  })

  it('短文本 repr', () => {
    const c = new Comment('short text')
    expect(c.toString()).toContain('short text')
  })

  it('长文本截断 repr', () => {
    const c = new Comment('presented as C natural in the 1660 print.')
    expect(c.toString()).toContain('...')
  })

  it('Comment 有 style（对照 StyleMixin，editorial.py:127）', () => {
    const c = new Comment('note')
    expect(c.hasStyleInformation).toBe(false)
    const s = c.style
    expect(c.hasStyleInformation).toBe(true)
    expect(s.units).toBe('tenths')
  })
})
