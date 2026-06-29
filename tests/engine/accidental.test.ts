import { describe, it, expect } from 'vitest'
import {
  Accidental, AccidentalException,
  resolveAccidentalName, nameToAlter, alterToName, modifierToAlter,
  alterToAccidentalName,
} from '@engine/pitch/Accidental'

/**
 * Accidental 类翻译测试（对照 pitch.py:937 Accidental）。
 */
describe('Accidental: 构造与 set', () => {
  it('字符串名构造', () => {
    const a = new Accidental('sharp')
    expect(a.name).toBe('sharp')
    expect(a.alter).toBe(1)
    expect(a.modifier).toBe('#')
  })

  it('natural 默认', () => {
    const a = new Accidental()
    expect(a.name).toBe('natural')
    expect(a.alter).toBe(0)
    expect(a.modifier).toBe('')
  })

  it('数字 alter 构造（对照 pitch.py:1217）', () => {
    const a = new Accidental(2)
    expect(a.name).toBe('double-sharp')
    expect(a.modifier).toBe('##')
  })

  it('modifier 字符串构造', () => {
    const a = new Accidental('--')
    expect(a.name).toBe('double-flat')
    expect(a.alter).toBe(-2)
  })

  it('别名构造（对照 alternateNameToAccidentalName）', () => {
    expect(new Accidental('is').name).toBe('sharp')
    expect(new Accidental('eses').name).toBe('double-flat')
    expect(new Accidental('quarter-sharp').name).toBe('half-sharp')
    expect(new Accidental('n').name).toBe('natural')
  })

  it('不支持的名抛 AccidentalException', () => {
    expect(() => new Accidental('flat-flat-up')).toThrow(AccidentalException)
  })

  it('allowNonStandardValue 允许非标准', () => {
    const a = new Accidental('natural')
    a.set('quintuple-sharp', { allowNonStandardValue: true })
    expect(a.name).toBe('quintuple-sharp')
  })
})

describe('Accidental: listNames', () => {
  it('返回 13 个标准名（对照 pitch.py:1148）', () => {
    const names = Accidental.listNames()
    expect(names).toContain('sharp')
    expect(names).toContain('double-flat')
    expect(names).toContain('half-sharp')
    expect(names.length).toBe(13)
  })
})

describe('Accidental: isTwelveTone', () => {
  it('十二平均律记号 → true', () => {
    expect(new Accidental('sharp').isTwelveTone()).toBe(true)
    expect(new Accidental('flat').isTwelveTone()).toBe(true)
  })
  it('微调记号 → false（对照 pitch.py:1289）', () => {
    expect(new Accidental('half-flat').isTwelveTone()).toBe(false)
    expect(new Accidental('one-and-a-half-sharp').isTwelveTone()).toBe(false)
  })
})

describe('Accidental: displayType', () => {
  it('默认 normal', () => {
    expect(new Accidental('sharp').displayType).toBe('normal')
  })
  it('设置合法值', () => {
    const a = new Accidental('flat')
    a.displayType = 'always'
    expect(a.displayType).toBe('always')
  })
  it('非法值抛 AccidentalException', () => {
    const a = new Accidental('flat')
    expect(() => { a.displayType = 'underwater' }).toThrow(AccidentalException)
  })
})

describe('Accidental: displayStatus（三态）', () => {
  it('默认 undefined（未处理）', () => {
    expect(new Accidental('sharp').displayStatus).toBeUndefined()
  })
  it('设 true/false', () => {
    const a = new Accidental('sharp')
    a.displayStatus = true
    expect(a.displayStatus).toBe(true)
    a.displayStatus = false
    expect(a.displayStatus).toBe(false)
  })
  it('非法值抛错', () => {
    const a = new Accidental('sharp')
    expect(() => { ;(a as { displayStatus: number }).displayStatus = 2 }).toThrow(AccidentalException)
  })
})

describe('Accidental: unicode', () => {
  it('flat → ♭', () => {
    expect(new Accidental('flat').unicode).toBe('♭')
  })
  it('sharp → ♯', () => {
    expect(new Accidental('sharp').unicode).toBe('♯')
  })
  it('natural → ♮', () => {
    expect(new Accidental('natural').unicode).toBe('♮')
  })
})

describe('Accidental: fullName', () => {
  it('同 name（对照 pitch.py:1590）', () => {
    expect(new Accidental('double-flat').fullName).toBe('double-flat')
    // 别名转标准名
    expect(new Accidental('quarter-flat').fullName).toBe('half-flat')
  })
})

describe('Accidental: 比较（对照 pitch.py:1037/1106）', () => {
  it('equals 按 name', () => {
    expect(new Accidental('sharp').equals(new Accidental('sharp'))).toBe(true)
    expect(new Accidental('sharp').equals(new Accidental('flat'))).toBe(false)
    expect(new Accidental('sharp').equals({})).toBe(false)
  })
  it('lessThan/greaterThan 按 alter', () => {
    const sharp = new Accidental('sharp')
    const flat = new Accidental('flat')
    expect(flat.lessThan(sharp)).toBe(true)
    expect(sharp.greaterThan(flat)).toBe(true)
  })
})

describe('Accidental: setAttributeIndependently', () => {
  it('独立设 alter 不改 name（对照 pitch.py:1313）', () => {
    const a = new Accidental('natural')
    a.setAttributeIndependently('alter', 1)
    expect(a.alter).toBe(1)
    expect(a.name).toBe('natural')  // name 不变
  })
  it('独立设 modifier', () => {
    const a = new Accidental('natural')
    a.setAttributeIndependently('modifier', '$')
    expect(a.modifier).toBe('$')
  })
  it('非法属性抛错', () => {
    const a = new Accidental('natural')
    expect(() => a.setAttributeIndependently('color' as 'name', 'red')).toThrow(AccidentalException)
  })
})

describe('Accidental: inheritDisplay', () => {
  it('继承显示属性（对照 pitch.py:1349）', () => {
    const a = new Accidental('double-flat')
    a.displayType = 'always'
    const b = new Accidental('sharp')
    b.inheritDisplay(a)
    expect(b.displayType).toBe('always')
  })
  it('other=undefined 不抛错', () => {
    const b = new Accidental('sharp')
    expect(() => b.inheritDisplay(undefined)).not.toThrow()
  })
})

describe('Accidental: 属性联动', () => {
  it('设 name 同步 alter/modifier', () => {
    const a = new Accidental('natural')
    a.name = 'flat'
    expect(a.alter).toBe(-1)
    expect(a.modifier).toBe('-')
  })
  it('设 alter 同步 name/modifier', () => {
    const a = new Accidental('natural')
    a.alter = 2
    expect(a.name).toBe('double-sharp')
    expect(a.modifier).toBe('##')
  })
  it('设已知 modifier 同步 name/alter', () => {
    const a = new Accidental('natural')
    a.modifier = '#'
    expect(a.name).toBe('sharp')
    expect(a.alter).toBe(1)
  })
  it('设未知 modifier 保留但不同步（对照 pitch.py:1450）', () => {
    const a = new Accidental('sharp')
    a.modifier = '&'
    expect(a.modifier).toBe('&')
    expect(a.name).toBe('sharp')  // name 不变
  })
})

describe('纯函数辅助', () => {
  it('resolveAccidentalName', () => {
    expect(resolveAccidentalName('sharp')).toBe('sharp')
    expect(resolveAccidentalName('#')).toBe('sharp')
    expect(resolveAccidentalName(1)).toBe('sharp')
    expect(resolveAccidentalName('is')).toBe('sharp')
  })
  it('nameToAlter / alterToName', () => {
    expect(nameToAlter('sharp')).toBe(1)
    expect(alterToName(-2)).toBe('double-flat')
  })
  it('modifierToAlter', () => {
    expect(modifierToAlter('#')).toBe(1)
    expect(modifierToAlter('-')).toBe(-1)
  })
  it('alterToAccidentalName（MusicXML 符号名）', () => {
    expect(alterToAccidentalName(1)).toBe('sharp')
    expect(alterToAccidentalName(0.5)).toBe('quarter-sharp')
    expect(alterToAccidentalName(-2)).toBe('flat-flat')
  })
})
