import { SongXmlException } from '@engine/exceptions21'
import isNumber from 'lodash/isNumber'
import defaultTo from 'lodash/defaultTo'
import { fracLess, fracGreater, fracEqual, fracAdd, fracSub } from '@engine/common/numberTools'
import type { OffsetQL } from '@engine/common/numberTools'

/**
 * 排序元组。
 *
 * 6 字段元组，用于 Stream 元素排序。比较时按字段顺序：
 * atEnd → offset → priority → classSortOrder → isNotGrace → insertIndex
 *
 * atEnd=1 的元素（如 final barline）排在所有其他元素之后（等同 Infinity）。
 *
 * 字段说明：
 * - atEnd: 0=正常, 1=末尾元素（排序为 Infinity）
 * - offset: 在 Stream 内的时间位置
 * - priority: 同 offset 时的次级排序权重
 * - classSortOrder: 类排序权重（clef=0 < key=2 < time=6 < note=20）
 * - isNotGrace: 1=普通音符, 0=装饰音（装饰音排在普通音前）
 * - insertIndex: 插入序号（最后兜底，保证稳定排序）
 */

/** 排序异常。 */
export class SortingException extends SongXmlException {
  static className = 'SortingException'
}

/** 字段名列表（ namedtuple _fields）。 */
const SORT_TUPLE_FIELDS = ['atEnd', 'offset', 'priority', 'classSortOrder', 'isNotGrace', 'insertIndex'] as const

export class SortTuple {
  static className = 'SortTuple'
  readonly atEnd: number
  readonly offset: OffsetQL
  readonly priority: number
  readonly classSortOrder: number
  readonly isNotGrace: number
  readonly insertIndex: number

  constructor(
    atEnd = 0,
    offset: OffsetQL = 0,
    priority = 0,
    classSortOrder = 0,
    isNotGrace = 1,
    insertIndex = 0,
  ) {
    this.atEnd = atEnd
    this.offset = offset
    this.priority = priority
    this.classSortOrder = classSortOrder
    this.isNotGrace = isNotGrace
    this.insertIndex = insertIndex
  }

  /** 比较两个 SortTuple（返回 -1/0/1，按元组逐元素比较）。 */
  compareTo(other: SortTuple): number {
    for (const field of SORT_TUPLE_FIELDS) {
      const a = this[field] as OffsetQL
      const b = other[field] as OffsetQL
      if (field === 'offset') {
        if (fracLess(a, b)) return -1
        if (fracGreater(a, b)) return 1
        continue
      }
      const an = a as number
      const bn = b as number
      if (an < bn) return -1
      if (an > bn) return 1
    }
    return 0
  }

  /** 是否等于另一个 SortTuple 或一个数字（ __eq__）。 */
  equals(other: SortTuple | number): boolean {
    if (isNumber(other)) {
      if (this.atEnd === 1) return other === Infinity
      return fracEqual(this.offset, other)
    }
    return this.compareTo(other) === 0
  }

  /** 是否小于另一个 SortTuple 或数字（ __lt__）。 */
  lessThan(other: SortTuple | number): boolean {
    if (isNumber(other)) {
      if (this.atEnd === 1) return false
      return fracLess(this.offset, other)
    }
    return this.compareTo(other) < 0
  }

  /** 是否大于（ __gt__）。 */
  greaterThan(other: SortTuple | number): boolean {
    if (isNumber(other)) {
      if (this.atEnd === 1 && other !== Infinity) return true
      if (this.atEnd === 1) return false
      return fracGreater(this.offset, other)
    }
    return this.compareTo(other) > 0
  }

  /** 是否小于等于。 */
  lessThanOrEqual(other: SortTuple | number): boolean {
    return this.lessThan(other) || this.equals(other)
  }

  /** 是否大于等于。 */
  greaterThanOrEqual(other: SortTuple | number): boolean {
    return this.greaterThan(other) || this.equals(other)
  }

  /**
   * 修改部分字段返回新 SortTuple。
   * 原对象不变（不可变）。
   */
  modify(changes: Partial<Omit<SortTuple, 'modify' | 'add' | 'sub' | 'compareTo' | 'equals' | 'lessThan' | 'greaterThan' | 'lessThanOrEqual' | 'greaterThanOrEqual' | 'shortRepr'>>): SortTuple {
    return new SortTuple(
      defaultTo(changes.atEnd as number, this.atEnd),
      changes.offset !== undefined ? changes.offset : this.offset,
      defaultTo(changes.priority as number, this.priority),
      defaultTo(changes.classSortOrder as number, this.classSortOrder),
      defaultTo(changes.isNotGrace as number, this.isNotGrace),
      defaultTo(changes.insertIndex as number, this.insertIndex),
    )
  }

  /**
   * 逐字段相加返回新 SortTuple。
   * atEnd/isNotGrace 取 max，其他取和。
   */
  add(other: SortTuple): SortTuple {
    return new SortTuple(
      Math.max(this.atEnd, other.atEnd),
      fracAdd(this.offset, other.offset),
      this.priority + other.priority,
      this.classSortOrder + other.classSortOrder,
      Math.max(this.isNotGrace, other.isNotGrace),
      this.insertIndex + other.insertIndex,
    )
  }

  /**
   * 逐字段相减返回新 SortTuple。
   * atEnd/isNotGrace 取 min，其他取差。
   */
  sub(other: SortTuple): SortTuple {
    return new SortTuple(
      Math.min(this.atEnd, other.atEnd),
      fracSub(this.offset, other.offset),
      this.priority - other.priority,
      this.classSortOrder - other.classSortOrder,
      Math.min(this.isNotGrace, other.isNotGrace),
      this.insertIndex - other.insertIndex,
    )
  }

  /**
   * 可读表示。
   * 例：'4.0 <0.20.3>' 或 'End <0.-5.[Grace].0>'
   */
  shortRepr(): string {
    const parts: string[] = []
    if (this.atEnd) {
      parts.push('End')
    } else {
      parts.push(String(this.offset))
    }
    parts.push(' <')
    parts.push(String(this.priority))
    parts.push('.')
    parts.push(String(this.classSortOrder))
    if (this.isNotGrace === 0) {
      parts.push('.[Grace]')
    }
    parts.push('.')
    parts.push(String(this.insertIndex))
    parts.push('>')
    return parts.join('')
  }

  toString(): string {
    return `SortTuple(atEnd=${this.atEnd}, offset=${this.offset}, priority=${this.priority}, classSortOrder=${this.classSortOrder}, isNotGrace=${this.isNotGrace}, insertIndex=${this.insertIndex})`
  }
}

// ---- 单例常量 ----

/** offset=0, priority=0 的默认 SortTuple（ ZeroSortTupleDefault）。 */
export const ZERO_SORT_TUPLE_DEFAULT = new SortTuple(0, 0, 0, 0, 1, 0)

/** offset=0, priority=-Infinity 的低优先 SortTuple（ ZeroSortTupleLow）。 */
export const ZERO_SORT_TUPLE_LOW = new SortTuple(0, 0, -Infinity, 0, 1, 0)

/** offset=0, priority=Infinity 的高优先 SortTuple（ ZeroSortTupleHigh）。 */
export const ZERO_SORT_TUPLE_HIGH = new SortTuple(0, 0, Infinity, 0, 1, 0)
