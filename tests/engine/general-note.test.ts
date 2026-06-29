import { describe, it, expect } from 'vitest'
import { GeneralNote, NotRest, NotRestException, STEM_DIRECTION_NAMES, NOTEHEAD_TYPE_NAMES } from '@engine/note/GeneralNote'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { Lyric } from '@engine/note/Lyric'

// 测试用子类
class TestGeneralNote extends GeneralNote {
  toElement(): ReactElement { return el('gn') }
}
class TestNotRest extends NotRest {
  override readonly isNote = true
  override get quarterLength(): number { return 1 }
  toElement(): ReactElement { return el('nr') }
}

describe('GeneralNote', () => {
  it('默认 lyrics/expressions/articulations 为空', () => {
    const gn = new TestGeneralNote()
    expect(gn.lyrics).toEqual([])
    expect(gn.expressions).toEqual([])
    expect(gn.articulations).toEqual([])
    expect(gn.tie).toBeUndefined()
  })

  it('isNote/isRest/isChord 默认 false', () => {
    const gn = new TestGeneralNote()
    expect(gn.isNote).toBe(false)
    expect(gn.isRest).toBe(false)
    expect(gn.isChord).toBe(false)
  })

  it('lyric getter/setter', () => {
    const gn = new TestGeneralNote()
    gn.lyric = 'hello'
    expect(gn.lyric).toBe('hello')
    expect(gn.lyrics.length).toBe(1)
    expect(gn.lyrics[0].text).toBe('hello')
  })

  it('lyric = None 清除', () => {
    const gn = new TestGeneralNote()
    gn.lyric = 'test'
    gn.lyric = undefined
    expect(gn.lyrics.length).toBe(0)
  })

  it('lyric 多行', () => {
    const gn = new TestGeneralNote()
    gn.lyric = 'line1\nline2'
    expect(gn.lyrics.length).toBe(2)
    expect(gn.lyrics[0].number).toBe(1)
    expect(gn.lyrics[1].number).toBe(2)
  })

  it('addLyric', () => {
    const gn = new TestGeneralNote()
    gn.addLyric('first')
    gn.addLyric('second', 3)
    expect(gn.lyrics[1].text).toBe('second')
    expect(gn.lyrics[1].number).toBe(3)
  })

  it('addLyric 替换同号', () => {
    const gn = new TestGeneralNote()
    gn.addLyric('hello', 1)
    gn.addLyric('world', 1)
    expect(gn.lyrics[0].text).toBe('world')
    expect(gn.lyrics.length).toBe(1)
  })

  it('insertLyric', () => {
    const gn = new TestGeneralNote()
    gn.addLyric('second')
    gn.insertLyric('first', 0)
    expect(gn.lyrics[0].text).toBe('first')
    expect(gn.lyrics[0].number).toBe(1)
    expect(gn.lyrics[1].text).toBe('second')
    expect(gn.lyrics[1].number).toBe(2)
  })
})

describe('NotRest', () => {
  it('默认 stemDirection=unspecified', () => {
    const nr = new TestNotRest()
    expect(nr.stemDirection).toBe('unspecified')
  })

  it('stemDirection = up', () => {
    const nr = new TestNotRest()
    nr.stemDirection = 'up'
    expect(nr.stemDirection).toBe('up')
  })

  it('stemDirection = none → noStem', () => {
    const nr = new TestNotRest()
    nr.stemDirection = 'none'
    expect(nr.stemDirection).toBe('noStem')
  })

  it('stemDirection = undefined → unspecified', () => {
    const nr = new TestNotRest()
    nr.stemDirection = 'up'
    nr.stemDirection = undefined
    expect(nr.stemDirection).toBe('unspecified')
  })

  it('stemDirection 非法抛错', () => {
    const nr = new TestNotRest()
    expect(() => { nr.stemDirection = 'junk' }).toThrow(NotRestException)
  })

  it('notehead = diamond', () => {
    const nr = new TestNotRest()
    nr.notehead = 'diamond'
    expect(nr.notehead).toBe('diamond')
  })

  it('notehead = none → undefined', () => {
    const nr = new TestNotRest()
    nr.notehead = 'none'
    expect(nr.notehead).toBeUndefined()
  })

  it('notehead 非法抛错', () => {
    const nr = new TestNotRest()
    expect(() => { nr.notehead = 'junk' }).toThrow(NotRestException)
  })

  it('noteheadFill = no → false', () => {
    const nr = new TestNotRest()
    nr.noteheadFill = 'no'
    expect(nr.noteheadFill).toBe(false)
  })

  it('noteheadFill = yes → true', () => {
    const nr = new TestNotRest()
    nr.noteheadFill = 'yes'
    expect(nr.noteheadFill).toBe(true)
  })

  it('noteheadParenthesis', () => {
    const nr = new TestNotRest()
    expect(nr.noteheadParenthesis).toBe(false)
    nr.noteheadParenthesis = true
    expect(nr.noteheadParenthesis).toBe(true)
  })

  it('volume 延迟创建', () => {
    const nr = new TestNotRest()
    expect(nr.hasVolumeInformation()).toBe(false)
    const v = nr.volume
    expect(nr.hasVolumeInformation()).toBe(true)
    expect(v.client).toBe(nr)
  })
})

describe('常量', () => {
  it('STEM_DIRECTION_NAMES', () => {
    expect(STEM_DIRECTION_NAMES).toContain('up')
    expect(STEM_DIRECTION_NAMES).toContain('down')
    expect(STEM_DIRECTION_NAMES).toContain('noStem')
  })

  it('NOTEHEAD_TYPE_NAMES', () => {
    expect(NOTEHEAD_TYPE_NAMES).toContain('normal')
    expect(NOTEHEAD_TYPE_NAMES).toContain('diamond')
    expect(NOTEHEAD_TYPE_NAMES).toContain('slash')
  })
})
