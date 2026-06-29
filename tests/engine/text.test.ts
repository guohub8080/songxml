import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { prependArticle, postpendArticle, TextBox } from '@engine/text'

describe('prependArticle', () => {
  it('英文 The', () => {
    expect(prependArticle('Ale is Dear, The')).toBe('The Ale is Dear')
  })
  it('指定语言', () => {
    expect(prependArticle('Ale is Dear, The', 'en')).toBe('The Ale is Dear')
    expect(prependArticle('Ale is Dear, The', 'it')).toBe('Ale is Dear, The')
  })
  it('意大利语 Il', () => {
    expect(prependArticle('Combattimento di Tancredi e Clorinda, Il', 'it'))
      .toBe('Il Combattimento di Tancredi e Clorinda')
  })
  it('无逗号不改', () => {
    expect(prependArticle('Hello World')).toBe('Hello World')
  })
  it('非冠词不改', () => {
    expect(prependArticle('Hello, World')).toBe('Hello, World')
  })
})

describe('postpendArticle', () => {
  it('英文 The', () => {
    expect(postpendArticle('The Ale is Dear')).toBe('Ale is Dear, The')
  })
  it('指定语言', () => {
    expect(postpendArticle('The Ale is Dear', 'it')).toBe('The Ale is Dear')
  })
  it('意大利语 Il', () => {
    expect(postpendArticle('Il Combattimento di Tancredi e Clorinda', 'it'))
      .toBe('Combattimento di Tancredi e Clorinda, Il')
  })
  it('无空格不改', () => {
    expect(postpendArticle('Hello')).toBe('Hello')
  })
})

describe('TextBox', () => {
  it('构造 + content', () => {
    const tb = new TextBox('Hello')
    expect(tb.content).toBe('Hello')
  })

  it('默认 page=1', () => {
    const tb = new TextBox('test')
    expect(tb.page).toBe(1)
  })

  it('page 设置', () => {
    const tb = new TextBox('test')
    tb.page = 3
    expect(tb.page).toBe(3)
  })

  it('默认样式 absoluteX=500', () => {
    const tb = new TextBox('test')
    expect(tb.style.absoluteX).toBe(500)
    expect(tb.style.absoluteY).toBe(500)
  })

  it('classSortOrder = -31', () => {
    const tb = new TextBox('test')
    expect(tb.classSortOrder).toBe(-31)
  })

  it('toElement 产出 <direction><words>', () => {
    const tb = new TextBox('Con fuoco')
    const xml = renderToXmlFragment(tb.toElement())
    expect(xml).toContain('<words')
    expect(xml).toContain('Con fuoco')
  })
})
