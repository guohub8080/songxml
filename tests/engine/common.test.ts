import { describe, it, expect } from 'vitest'
import {
  numToIntOrFloat, opFrac, nearestMultiple, roundToHalfInteger, dotMultiplier,
  getNumFromStr, hyphenToCamelCase, camelCaseToHyphen, spaceCamelCase,
  stripAccents, formatStr, whitespaceEqual, parenthesesMatch,
  isNum, isListLike,
} from '@engine/common'
import { Fraction } from '@engine/common/Fraction'

describe('numberTools', () => {
  it('numToIntOrFloat: 整数返回 int', () => {
    expect(numToIntOrFloat(1.0)).toBe(1)
    expect(numToIntOrFloat(2)).toBe(2)
    expect(numToIntOrFloat(-5)).toBe(-5)
  })
  it('numToIntOrFloat: 非整数返回 float', () => {
    expect(numToIntOrFloat(1.5)).toBe(1.5)
    expect(numToIntOrFloat(1.00003)).toBe(1.00003)
  })
  it('numToIntOrFloat: 接近整数视为整数', () => {
    expect(numToIntOrFloat(0.999999999)).toBe(1)
    expect(numToIntOrFloat(1.0000000005)).toBe(1)
  })
  it('numToIntOrFloat: 字符串', () => {
    expect(numToIntOrFloat('1.0')).toBe(1)
    expect(numToIntOrFloat('1.25')).toBe(1.25)
  })
  it('opFrac: 整数→float', () => {
    expect(opFrac(3)).toBe(3.0)
  })
  it('opFrac: 1/3→Fraction', () => {
    const r = opFrac(1/3)
    expect(r).toBeInstanceOf(Fraction)
  })
  it('opFrac: 1/4→0.25 (2的幂分母)', () => {
    expect(opFrac(0.25)).toBe(0.25)
  })
  it('opFrac: None→0.0', () => {
    expect(opFrac(null)).toBe(0.0)
  })
  it('nearestMultiple', () => {
    const [val, mult] = nearestMultiple(7.1, 2)
    expect(val).toBe(8)
    expect(mult).toBe(4)
  })
  it('roundToHalfInteger', () => {
    expect(roundToHalfInteger(1.3)).toBe(1.5)
    expect(roundToHalfInteger(1.7)).toBe(1.5)
    expect(roundToHalfInteger(2.1)).toBe(2.0)
  })
  it('dotMultiplier: 0 dots = 1, 1 dot = 1.5, 2 dots = 1.75', () => {
    expect(dotMultiplier(0)).toBe(1)
    expect(dotMultiplier(1)).toBe(1.5)
    expect(dotMultiplier(2)).toBe(1.75)
  })
})

describe('stringTools', () => {
  it('getNumFromStr', () => {
    expect(getNumFromStr('23a')).toEqual(['23', 'a'])
    expect(getNumFromStr('23a954Hello')).toEqual(['23954', 'aHello'])
    expect(getNumFromStr('')).toEqual(['', ''])
  })
  it('hyphenToCamelCase', () => {
    expect(hyphenToCamelCase('movement-name')).toBe('movementName')
    expect(hyphenToCamelCase('voice')).toBe('voice')
    expect(hyphenToCamelCase('movement_name', '_')).toBe('movementName')
  })
  it('camelCaseToHyphen', () => {
    expect(camelCaseToHyphen('movementName')).toBe('movement-name')
    expect(camelCaseToHyphen('MovementName')).toBe('movement-name')
    expect(camelCaseToHyphen('movementNameName')).toBe('movement-name-name')
  })
  it('spaceCamelCase', () => {
    expect(spaceCamelCase('thisIsATest')).toBe('this Is A Test')
    expect(spaceCamelCase('movement3')).toBe('movement 3')
  })
  it('stripAccents', () => {
    expect(stripAccents('café')).toBe('cafe')
    expect(stripAccents('naïve')).toBe('naive')
  })
  it('formatStr', () => {
    expect(formatStr('  hello   world  ')).toBe('hello world')
  })
  it('whitespaceEqual', () => {
    expect(whitespaceEqual('  hello \n there ', 'hello there')).toBe(true)
    expect(whitespaceEqual('hello', 'bye')).toBe(false)
  })
  it('parenthesesMatch', () => {
    expect(parenthesesMatch('(a(b)c)')[0]).toBe(true)
    expect(parenthesesMatch('(a(b)c')[0]).toBe(false)
    expect(parenthesesMatch(')(')[0]).toBe(false)
  })
})

describe('classTools', () => {
  it('isNum', () => {
    expect(isNum(5)).toBe(true)
    expect(isNum(3.14)).toBe(true)
    expect(isNum(NaN)).toBe(false)
    expect(isNum('5')).toBe(false)
    expect(isNum(null)).toBe(false)
  })
  it('isListLike', () => {
    expect(isListLike([1, 2])).toBe(true)
    expect(isListLike('abc')).toBe(false)
    expect(isListLike(42)).toBe(false)
  })
})
