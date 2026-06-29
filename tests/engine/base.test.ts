import { describe, it, expect } from 'vitest'
import { SongXmlObject } from '@engine/base'
import { Note } from '@engine/note/Note'
import { TrebleClef } from '@engine/clef/Clef'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import isNil from 'lodash/isNil'

// 测试用简单子类
class TestObj extends SongXmlObject {
  override classSortOrder = 20
  override get quarterLength(): number { return 1 }
  override toElement(): ReactElement { return el('test') }
}

describe('SongXmlObject 基础属性', () => {
  it('默认值', () => {
    const o = new TestObj()
    expect(o.offset).toBe(0)
    expect(o.priority).toBe(0)
    expect(o.classSortOrder).toBe(20)
    expect(o.atEnd).toBe(0)
    expect(o.groups).toEqual([])
    expect(o.id).toBeUndefined()
  })

  it('isStream 默认 false', () => {
    const o = new TestObj()
    expect(o.isStream).toBe(false)
  })

  it('classes 返回继承链', () => {
    const o = new TestObj()
    expect(o.classes[0]).toBe('TestObj')
    expect(o.classes).toContain('SongXmlObject')
    expect(o.classes).toContain('ProtoSongXmlObject')
  })

  it('classSet 包含类名', () => {
    const o = new TestObj()
    expect(o.classSet.has('TestObj')).toBe(true)
    expect(o.classSet.has('SongXmlObject')).toBe(true)
    expect(o.classSet.has('Note')).toBe(false)
  })
})

describe('SongXmlObject style/editorial/derivation', () => {
  it('hasStyleInformation 初始 false', () => {
    const o = new TestObj()
    expect(o.hasStyleInformation).toBe(false)
  })

  it('访问 style 后创建', () => {
    const o = new TestObj()
    const s = o.style
    expect(o.hasStyleInformation).toBe(true)
    expect(s.units).toBe('tenths')
  })

  it('hasEditorialInformation 初始 false', () => {
    const o = new TestObj()
    expect(o.hasEditorialInformation).toBe(false)
  })

  it('访问 editorial 后创建', () => {
    const o = new TestObj()
    const ed = o.editorial
    expect(o.hasEditorialInformation).toBe(true)
    expect(ed.hasData).toBe(false)
  })

  it('derivation 延迟创建', () => {
    const o = new TestObj()
    const d = o.derivation
    expect(d.client).toBe(o)
    expect(d.method).toBeUndefined()
  })
})

describe('SongXmlObject sortTuple', () => {
  it('默认值', () => {
    const o = new TestObj()
    const st = o.sortTuple()
    expect(st.atEnd).toBe(0)
    expect(st.offset).toBe(0)
    expect(st.priority).toBe(0)
    expect(st.classSortOrder).toBe(20)
    expect(st.isNotGrace).toBe(1)
  })

  it('修改 offset/priority 后反映', () => {
    const o = new TestObj()
    o.offset = 4.0
    o.priority = -3
    const st = o.sortTuple()
    expect(st.offset).toBe(4.0)
    expect(st.priority).toBe(-3)
  })

  it('Clef classSortOrder=0', () => {
    const c = new TrebleClef()
    const st = c.sortTuple()
    expect(st.classSortOrder).toBe(0)
  })
})

describe('SongXmlObject mergeAttributes', () => {
  it('合并 id 和 groups', () => {
    const a = new TestObj()
    const b = new TestObj()
    b.id = 'testId'
    b.groups.push('group1')
    a.mergeAttributes(b)
    expect(a.id).toBe('testId')
    expect(a.groups).toContain('group1')
  })

  it('不合并空 id', () => {
    const a = new TestObj()
    a.id = 'original'
    const b = new TestObj()
    a.mergeAttributes(b)
    expect(a.id).toBe('original')
  })
})

describe('SongXmlObject offset', () => {
  it('getOffsetBySite 返回 offset', () => {
    const o = new TestObj()
    o.offset = 5.0
    expect(o.getOffsetBySite()).toBe(5.0)
  })

  it('setOffsetBySite 设置 offset', () => {
    const o = new TestObj()
    o.setOffsetBySite(undefined, 3.0)
    expect(o.offset).toBe(3.0)
  })

  it('getOffsetInHierarchy 返回 offset', () => {
    const o = new TestObj()
    o.offset = 7.0
    expect(o.getOffsetInHierarchy()).toBe(7.0)
  })
})

describe('SongXmlObject clone', () => {
  it('clone 返回新实例', () => {
    const o = new TestObj()
    o.offset = 5
    o.priority = 3
    const c = o.clone()
    expect(c).not.toBe(o)
    expect(c.offset).toBe(5)
    expect(c.priority).toBe(3)
  })

  it('clone 的 derivation 指向原对象', () => {
    const o = new TestObj()
    const c = o.clone()
    expect(c.derivation.origin).toBe(o)
    expect(c.derivation.method).toBe('__deepcopy__')
  })

  it('clone groups 是新数组', () => {
    const o = new TestObj()
    o.groups.push('a')
    const c = o.clone()
    c.groups.push('b')
    expect(o.groups).toEqual(['a'])
    expect(c.groups).toEqual(['a', 'b'])
  })
})

describe('SongXmlObject toString', () => {
  it('无 id', () => {
    const o = new TestObj()
    const s = o.toString()
    expect(s).toContain('TestObj')
  })

  it('有 id', () => {
    const o = new TestObj()
    o.id = 'P1'
    expect(o.toString()).toContain('id=P1')
  })
})

// 避免 unused
void isNil
void renderToXmlFragment
void Note
