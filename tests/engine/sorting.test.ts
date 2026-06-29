import { describe, it, expect } from 'vitest'
import {
  SortTuple,
  SortingException,
  ZERO_SORT_TUPLE_DEFAULT,
  ZERO_SORT_TUPLE_LOW,
  ZERO_SORT_TUPLE_HIGH,
} from '@engine/sorting'

describe('SortTuple 构造', () => {
  it('默认值', () => {
    const st = new SortTuple()
    expect(st.atEnd).toBe(0)
    expect(st.offset).toBe(0)
    expect(st.priority).toBe(0)
    expect(st.classSortOrder).toBe(0)
    expect(st.isNotGrace).toBe(1)
    expect(st.insertIndex).toBe(0)
  })

  it('位置参数构造', () => {
    const st = new SortTuple(0, 4.0, 0, 20, 1, 323)
    expect(st.offset).toBe(4.0)
    expect(st.classSortOrder).toBe(20)
    expect(st.insertIndex).toBe(323)
  })
})

describe('SortTuple 与数字比较', () => {
  const st = new SortTuple(0, 4.0, 0, 20, 1, 0)

  it('st < 5.0', () => {
    expect(st.lessThan(5.0)).toBe(true)
  })
  it('st > 3.0', () => {
    expect(st.greaterThan(3.0)).toBe(true)
  })
  it('st == 4.0', () => {
    expect(st.equals(4.0)).toBe(true)
  })
  it('st <= 4.0', () => {
    expect(st.lessThanOrEqual(4.0)).toBe(true)
  })
  it('st >= 4.0', () => {
    expect(st.greaterThanOrEqual(4.0)).toBe(true)
  })
})

describe('SortTuple atEnd（末尾元素）', () => {
  const atEnd = new SortTuple(1, 0, 0, -5, 1, 0)

  it('atEnd > 999999（排在所有正常元素后）', () => {
    expect(atEnd.greaterThan(999999)).toBe(true)
  })
  it('atEnd == Infinity', () => {
    expect(atEnd.equals(Infinity)).toBe(true)
  })
  it('atEnd < 5.0 为 false', () => {
    expect(atEnd.lessThan(5.0)).toBe(false)
  })
})

describe('SortTuple 与 SortTuple 比较', () => {
  it('按 offset 比较', () => {
    const a = new SortTuple(0, 1.0, 0, 20, 1, 0)
    const b = new SortTuple(0, 2.0, 0, 20, 1, 0)
    expect(a.lessThan(b)).toBe(true)
    expect(b.greaterThan(a)).toBe(true)
  })

  it('同 offset 按 classSortOrder 比较', () => {
    const clef = new SortTuple(0, 0, 0, 0, 1, 0)
    const note = new SortTuple(0, 0, 0, 20, 1, 0)
    expect(clef.lessThan(note)).toBe(true)
  })

  it('同 offset 同 classSortOrder 按 insertIndex 比较', () => {
    const a = new SortTuple(0, 0, 0, 20, 1, 1)
    const b = new SortTuple(0, 0, 0, 20, 1, 2)
    expect(a.lessThan(b)).toBe(true)
  })

  it('equals', () => {
    const a = new SortTuple(0, 1.0, 0, 20, 1, 5)
    const b = new SortTuple(0, 1.0, 0, 20, 1, 5)
    expect(a.equals(b)).toBe(true)
  })
})

describe('SortTuple modify', () => {
  it('修改 offset 返回新实例', () => {
    const st = new SortTuple(0, 1.0, 0, 20, 1, 32)
    const st2 = st.modify({ offset: 2.0 })
    expect(st2.offset).toBe(2.0)
    expect(st2.insertIndex).toBe(32)
    // 原对象不变
    expect(st.offset).toBe(1.0)
  })

  it('修改多个字段', () => {
    const st = new SortTuple(0, 1.0, 0, 20, 1, 32)
    const st2 = st.modify({ atEnd: 1, isNotGrace: 0 })
    expect(st2.atEnd).toBe(1)
    expect(st2.isNotGrace).toBe(0)
    expect(st2.offset).toBe(1.0)
  })
})

describe('SortTuple add / sub', () => {
  it('add 逐字段相加（atEnd/isNotGrace 取 max）', () => {
    const a = new SortTuple(0, 10, 0, 20, 1, 0)
    const b = new SortTuple(0, 10, 0, -20, 1, 0)
    const c = a.add(b)
    expect(c.offset).toBe(20)
    expect(c.classSortOrder).toBe(0)
    expect(c.atEnd).toBe(0)
  })

  it('sub 逐字段相减（atEnd/isNotGrace 取 min）', () => {
    const a = new SortTuple(0, 10, 0, -20, 1, 0)
    const b = new SortTuple(0, 10, 0, 20, 1, 0)
    const c = a.sub(b)
    expect(c.offset).toBe(0)
    expect(c.classSortOrder).toBe(-40)
    expect(c.atEnd).toBe(0)
  })
})

describe('SortTuple shortRepr', () => {
  it('普通', () => {
    const st = new SortTuple(0, 1.0, 0, 20, 1, 323)
    expect(st.shortRepr()).toBe('1 <0.20.323>')
  })

  it('atEnd', () => {
    const st = new SortTuple(1, 0, 0, -5, 1, 0)
    expect(st.shortRepr()).toBe('End <0.-5.0>')
  })

  it('Grace（装饰音）', () => {
    const st = new SortTuple(0, 1.0, 4, 7, 0, 200)
    expect(st.shortRepr()).toBe('1 <4.7.[Grace].200>')
  })
})

describe('单例常量', () => {
  it('ZERO_SORT_TUPLE_DEFAULT', () => {
    expect(ZERO_SORT_TUPLE_DEFAULT.offset).toBe(0)
    expect(ZERO_SORT_TUPLE_DEFAULT.priority).toBe(0)
  })
  it('ZERO_SORT_TUPLE_LOW priority=-Infinity', () => {
    expect(ZERO_SORT_TUPLE_LOW.priority).toBe(-Infinity)
  })
  it('ZERO_SORT_TUPLE_HIGH priority=Infinity', () => {
    expect(ZERO_SORT_TUPLE_HIGH.priority).toBe(Infinity)
  })
})
